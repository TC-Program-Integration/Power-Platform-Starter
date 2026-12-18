#!/usr/bin/env node
/**
 * Deploys this project to its Dataverse dev environment in one command: the schema, the flows, the
 * web resources, the command buttons and the optional Azure Function, through the XrmToolBox CLI
 * (and az for the function). The steps come from deploy.config.json (see deploy.config.example.json).
 *
 *   pnpm deploy:dev                       every step the config configures
 *   pnpm deploy:dev --only schema,flows   just these
 *   pnpm deploy:dev --dry-run             the commands and the target org, nothing run
 *   pnpm deploy:dev --yes                 no question
 *   pnpm deploy:dev --allow-branch        from a branch other than main (a dirty tree is always refused)
 *
 * Before anything: the target org (pac org who), the git state, and a question. Then the steps, in
 * order, stopping at the first failure. After them: pnpm dv:verify (and --flows), and on success a
 * local tag deployed/dev/<yyyy-mm-dd-HHMM>, which is never pushed.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configFileName, readConfig, resolveCli, resolveConnection } from "./deploy/config.mjs";
import { parseArgs, usage } from "./deploy/args.mjs";
import { configuredSteps, planSteps, verifyPlan } from "./deploy/plan.mjs";
import { runSteps } from "./deploy/run.mjs";
import { askYes, readGitState, readOrg, refusals } from "./deploy/safety.mjs";
import { createDeployTag, deployTagName } from "./deploy/tag.mjs";

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/**
 * A reader for git in the project: runs git with the arguments and returns its output; throws on failure.
 * @param {string} root the project folder
 * @returns {(args: string[]) => string}
 */
export function gitReader(root) {
  return (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

/**
 * Runs the deploy and returns the exit code. Everything the deploy touches is a parameter, so the
 * tests can run it without Dataverse, git or a terminal.
 * @param {string[]} argv the arguments after the script name
 * @param {{ root?: string, env?: Record<string, string | undefined>, home?: string, exists?: (file: string) => boolean,
 *   git?: (args: string[]) => string, who?: () => Promise<{ ok: boolean, output: string }>,
 *   input?: NodeJS.ReadableStream, output?: NodeJS.WritableStream, log?: (line: string) => void,
 *   now?: Date, execute?: (command: object, root: string) => { ok: boolean, message: string } }} [deps]
 * @returns {Promise<number>} 0 on success (or a dry run, or a declined question), 1 on refusal or failure, 2 on bad arguments
 */
export async function deployDev(argv, deps = {}) {
  const root = deps.root ?? projectRoot;
  const env = deps.env ?? process.env;
  const log = deps.log ?? ((line) => console.log(line));
  const git = deps.git ?? gitReader(root);
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  if (options.help) {
    log(usage);
    return 0;
  }
  try {
    return await run(options, { ...deps, root, env, log, git });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

/**
 * The deploy proper, after the arguments are read. Throws a message when the deploy must stop before
 * anything runs; the caller prints it.
 * @param {ReturnType<typeof parseArgs>} options
 * @param {object} deps the resolved dependencies of deployDev
 * @returns {Promise<number>}
 */
async function run(options, deps) {
  const { root, env, log, git } = deps;
  const dryRun = options.dryRun;
  const config = readConfig(root);
  if (!config)
    throw new Error(
      `${configFileName} not found. Copy deploy.config.example.json to ${configFileName} and fill it in.`,
    );

  const configured = configuredSteps(root, config);
  const selected = options.only ?? configured;
  const notConfigured = selected.filter((name) => !configured.includes(name));
  if (notConfigured.length)
    throw new Error(
      `Not configured: ${notConfigured.join(", ")}. (buttons needs "app", function needs "function", schema needs a schema/ folder, flows a flows/build-all.py.)`,
    );
  if (selected.length === 0) throw new Error(`Nothing to deploy: ${configFileName} configures no step.`);

  const xtbSteps = selected.some((name) => name !== "function");
  const found = resolveCli(config, { env, home: deps.home ?? os.homedir(), exists: deps.exists ?? fs.existsSync });
  const connection = resolveConnection(config, env);
  if (xtbSteps && !found && !dryRun)
    throw new Error(
      "The XrmToolBox CLI was not found. Set cli in deploy.config.json or XTB_CLI, or install XrmToolBox (pnpm xrm).",
    );
  if (xtbSteps && !connection && !dryRun)
    throw new Error("No XrmToolBox connection: set connection in deploy.config.json or XTB_CONNECTION.");

  // pac is only a second opinion: the XrmToolBox connection is what the steps use, so it is named in the question.
  const org = await readOrg(deps.who);
  const target = `connection ${connection ?? "<none>"}${org.ok ? `, pac org ${org.org}` : ""}`;
  const state = readGitState(git);
  log(`Target:     ${target}${org.ok ? "" : " (pac org who failed: sign in with pac to see the org)"}`);
  log(`Branch:     ${state.branch}@${state.sha}`);
  log(`Steps:      ${selected.join(", ")}`);
  const reasons = refusals(state, options);
  if (reasons.length && !dryRun) throw new Error(`Refused:\n- ${reasons.join("\n- ")}`);
  if (reasons.length) log(`Would be refused:\n- ${reasons.join("\n- ")}`);

  const plan = planSteps({
    config,
    steps: selected,
    cli: found?.file ?? "xtb",
    connection: connection ?? "<connection>",
  });
  if (dryRun) {
    runSteps(plan, { root, dryRun: true, log });
    const checks = verifyPlan(selected);
    if (checks) runSteps([checks], { root, dryRun: true, log });
    log(`\nWould tag: ${deployTagName(deps.now)} (local only)`);
    return 0;
  }

  const question = `Deploy ${selected.join(", ")} to ${target} from ${state.branch}@${state.sha}?`;
  if (options.yes) log(`${question} yes (--yes)`);
  else if (!(await askYes(question, { input: deps.input ?? process.stdin, output: deps.output ?? process.stdout }))) {
    log("Cancelled. Nothing was deployed.");
    return 0;
  }

  const result = runSteps(plan, { root, dryRun: false, log, execute: deps.execute });
  if (!result.ok) {
    console.error(
      `\nDeploy stopped at step "${result.step}": ${result.command}${result.message ? ` (${result.message})` : ""}`,
    );
    console.error(
      "Steps before it finished; fix the cause and run the command again (use --only to skip finished steps).",
    );
    return 1;
  }

  const checks = verifyPlan(selected);
  if (checks && !runSteps([checks], { root, dryRun: false, log, execute: deps.execute }).ok) {
    console.error("\nDeployed, but the check failed (see above). No tag was created.");
    return 1;
  }

  const tag = deployTagName(deps.now);
  const tagged = createDeployTag(tag, git);
  if (tagged.ok) log(`\nTagged ${tag} (local only; it is not pushed).`);
  else console.error(`\nDeployed, but the tag ${tag} was not created: ${tagged.message}`);
  return tagged.ok ? 0 : 1;
}

const invokedDirectly =
  process.argv[1] !== undefined && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invokedDirectly) {
  process.exitCode = await deployDev(process.argv.slice(2));
}

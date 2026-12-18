/**
 * The steps of `pnpm deploy:dev` as lists of commands. Pure: nothing runs here, so the dry run and
 * the real run print and do the same thing.
 *
 * A command is { kind: "process", label, file, args, dir } (dir is relative to the project) or
 * { kind: "zip", label, dir, files, zipFile } (the function app's zip, written by the runner).
 */
import fs from "node:fs";
import path from "node:path";

export const functionZipFile = "tools/.out/deploy-function.zip";
const functionFiles = ["dist/main.js", "dist/main.js.map", "host.json", "package.json"];

/** Which steps the project can run, from the files it has and its config, in run order. */
export function configuredSteps(root, config) {
  const has = (file) => fs.existsSync(path.join(root, file));
  const steps = [];
  if (has("schema")) steps.push("schema");
  if (has("flows/build-all.py")) steps.push("flows");
  if (has("webresources.config.mjs")) steps.push("webresources");
  if (config.app) steps.push("buttons");
  if (config.function) steps.push("function");
  return steps;
}

/** A process command: `file args...`, run in `dir` (relative to the project, "." for the root). */
const processCommand = (label, file, args, dir = ".") => ({ kind: "process", label, file, args, dir });

/**
 * The steps to run, in run order, with their commands. The build (`node tools/build.mjs`) runs once,
 * before the first step that needs its output: the schema step, or else web resources or buttons.
 * @param {{ config: object, steps: string[], cli: string, connection: string }} input
 * @returns {{ name: string, commands: object[] }[]}
 */
export function planSteps({ config, steps, cli, connection }) {
  let built = false;
  const build = () => processCommand("build", "node", ["tools/build.mjs"]);
  const buildFirst = (commands) => {
    if (built) return commands;
    built = true;
    return [build(), ...commands];
  };
  const xtb = (...args) => processCommand("xtb", cli, args);
  const solution = config.solution;
  const plan = [];
  for (const name of steps) {
    if (name === "schema") {
      built = true;
      plan.push({
        name,
        commands: [
          build(),
          xtb(
            "run",
            "schema-as-code",
            "push",
            "--repo",
            ".",
            "--solution",
            solution,
            "-c",
            connection,
            "--env-type",
            "dev",
            "--yes",
          ),
        ],
      });
    } else if (name === "flows") {
      plan.push({
        name,
        commands: [
          processCommand("flows build", "uv", ["run", "python", "flows/build-all.py"]),
          xtb(
            "run",
            "flows-as-code",
            "push",
            "--folder",
            "flows",
            "--solution",
            solution,
            "-c",
            connection,
            "--env-type",
            "dev",
            "--yes",
          ),
        ],
      });
    } else if (name === "webresources") {
      plan.push({
        name,
        commands: buildFirst([
          xtb(
            "run",
            "webresources-manager",
            "push",
            "--links",
            "webresources.links.xml",
            "--solution",
            config.solution,
            "-c",
            connection,
            "--env-type",
            "dev",
            "--yes",
          ),
        ]),
      });
    } else if (name === "buttons") {
      plan.push({
        name,
        commands: buildFirst([
          xtb(
            "run",
            "command-buttons",
            "publish",
            "--repo",
            ".",
            "--app",
            config.app,
            "--solution",
            solution,
            "-c",
            connection,
            "--env-type",
            "dev",
            "--yes",
          ),
        ]),
      });
    } else if (name === "function") {
      plan.push({ name, commands: functionCommands(config.function) });
    }
  }
  return plan;
}

/** The function app's commands: build it, zip the deployable files, deploy the zip with az. */
export function functionCommands(fn) {
  return [
    processCommand("function build", "pnpm", ["-s", "run", "build"], fn.dir),
    { kind: "zip", label: "function zip", dir: fn.dir, files: functionFiles, zipFile: functionZipFile },
    processCommand("function deploy", "az", [
      "functionapp",
      "deployment",
      "source",
      "config-zip",
      "-g",
      fn.resourceGroup,
      "-n",
      fn.name,
      "--src",
      functionZipFile,
    ]),
  ];
}

/**
 * The checks after the steps: `dv:verify` for what the build produced (web resources, buttons,
 * and flows through the build's deploy file), and `--flows` when flows ran. Nothing when only the
 * function ran.
 * @param {string[]} ran the step names that ran
 * @returns {{ name: string, commands: object[] } | null}
 */
export function verifyPlan(ran) {
  const commands = [];
  if (ran.some((name) => ["schema", "webresources", "buttons"].includes(name)))
    commands.push(processCommand("dv:verify", "node", ["tools/dv-verify.mjs"]));
  if (ran.includes("flows"))
    commands.push(processCommand("dv:verify --flows", "node", ["tools/dv-verify.mjs", "--flows"]));
  return commands.length ? { name: "verify", commands } : null;
}

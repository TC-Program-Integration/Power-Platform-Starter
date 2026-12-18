/**
 * The command line of `pnpm deploy:dev`: which steps to run, and the safety switches.
 */

/** The steps, in the order they run. */
export const stepNames = ["schema", "flows", "webresources", "buttons", "function"];

/**
 * Reads the `--only` list ("schema,flows", or separated by spaces as PowerShell passes a comma list) into step names.
 * @param {string} text the comma-separated step names
 * @returns {string[]} the steps asked for
 */
export function parseOnly(text) {
  const asked = text
    .split(/[,\s]+/)
    .map((name) => name.trim())
    .filter(Boolean);
  if (asked.length === 0) throw new Error("--only needs at least one step: " + stepNames.join(", ") + ".");
  const unknown = asked.filter((name) => !stepNames.includes(name));
  if (unknown.length)
    throw new Error(`Unknown step(s) for --only: ${unknown.join(", ")}. Steps: ${stepNames.join(", ")}.`);
  return stepNames.filter((name) => asked.includes(name));
}

/**
 * Parses the arguments after the script name.
 * @param {string[]} argv the arguments, e.g. ["--only", "flows", "--yes"]
 * @returns {{ only: string[] | null, yes: boolean, dryRun: boolean, allowBranch: boolean, help: boolean }}
 *   only is null when --only is not given (every configured step runs)
 */
export function parseArgs(argv) {
  const options = { only: null, yes: false, dryRun: false, allowBranch: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") continue;
    if (arg === "--yes" || arg === "-y") options.yes = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--allow-branch") options.allowBranch = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--only") {
      const value = argv[++i];
      if (value === undefined) throw new Error("--only needs a value, for example --only schema,flows.");
      options.only = parseOnly(value);
    } else if (arg.startsWith("--only=")) options.only = parseOnly(arg.slice("--only=".length));
    else throw new Error(`Unknown option ${arg}. Run pnpm deploy:dev --help.`);
  }
  return options;
}

/** The help text printed by --help. */
export const usage = `Deploys the project to its Dataverse dev environment, in one command.

  pnpm deploy:dev                      every step the deploy.config.json configures
  pnpm deploy:dev --only schema,flows  just these steps (in run order)
  pnpm deploy:dev --dry-run            print the commands and the target, run nothing
  pnpm deploy:dev --yes                no confirmation question
  pnpm deploy:dev --allow-branch       deploy from a branch other than main (a dirty tree is always refused)

Steps: schema, flows, webresources, buttons, function. Configure them in deploy.config.json (see
deploy.config.example.json). After the steps: pnpm dv:verify, then a local tag deployed/dev/<date-time>.`;

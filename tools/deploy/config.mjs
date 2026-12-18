/**
 * Reads and checks deploy.config.json (the project's own file, not part of the kit), and finds
 * the XrmToolBox CLI the way tools/xrmtoolbox/common.ps1 does.
 */
import fs from "node:fs";
import path from "node:path";

export const configFileName = "deploy.config.json";
const allowedKeys = ["_readme", "cli", "connection", "solution", "app", "function"];
const functionKeys = ["dir", "resourceGroup", "name"];

/** Whether a value is a non-empty string. */
const isText = (value) => typeof value === "string" && value.trim() !== "";

/**
 * Checks a parsed deploy.config.json and returns it with the optional fields filled in.
 * @param {unknown} raw the parsed JSON
 * @returns {{ solution: string, connection?: string, cli?: string, app?: string, function?: { dir: string, resourceGroup: string, name: string } }}
 * @throws {Error} when a field is missing, misspelled or of the wrong type
 */
export function validateConfig(raw) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new Error(`${configFileName} must be a JSON object.`);
  const record = /** @type {Record<string, unknown>} */ (raw);
  const unknown = Object.keys(record).filter((key) => !allowedKeys.includes(key));
  if (unknown.length)
    throw new Error(`${configFileName}: unknown key(s) ${unknown.join(", ")}. Allowed: ${allowedKeys.join(", ")}.`);
  if (!isText(record.solution))
    throw new Error(`${configFileName}: "solution" (the solution's unique name) is required.`);
  for (const key of ["cli", "connection", "app"]) {
    if (record[key] !== undefined && !isText(record[key]))
      throw new Error(`${configFileName}: "${key}" must be a non-empty string.`);
  }
  const config = { solution: /** @type {string} */ (record.solution) };
  for (const key of ["cli", "connection", "app"]) {
    if (record[key] !== undefined) config[key] = /** @type {string} */ (record[key]);
  }
  if (record.function !== undefined) {
    const fn = /** @type {Record<string, unknown>} */ (record.function);
    if (typeof fn !== "object" || fn === null) throw new Error(`${configFileName}: "function" must be an object.`);
    const missing = functionKeys.filter((key) => !isText(fn[key]));
    if (missing.length) throw new Error(`${configFileName}: "function" needs ${missing.join(", ")} (text).`);
    config.function = {
      dir: /** @type {string} */ (fn.dir),
      resourceGroup: /** @type {string} */ (fn.resourceGroup),
      name: /** @type {string} */ (fn.name),
    };
  }
  return config;
}

/**
 * Reads deploy.config.json from the project root.
 * @param {string} root the project folder
 * @returns {ReturnType<typeof validateConfig> | null} null when the file does not exist
 */
export function readConfig(root) {
  const file = path.join(root, configFileName);
  if (!fs.existsSync(file)) return null;
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`${configFileName} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
  return validateConfig(raw);
}

/**
 * Where the XrmToolBox CLI may be installed, the same places tools/xrmtoolbox/common.ps1 looks
 * for XrmToolBox.exe; the CLI (XrmToolBox.Cli.exe) sits beside it.
 * @param {string} home the user's home folder
 * @returns {string[]} the candidate CLI paths, most likely first
 */
export function cliCandidates(home) {
  return [
    path.join(home, "XrmToolBox", "XrmToolBox.Cli.exe"),
    path.join(home, "Downloads", "XrmToolBox", "XrmToolBox.Cli.exe"),
    path.join(home, "scoop", "apps", "xrmtoolbox", "current", "XrmToolBox.Cli.exe"),
    path.join("C:\\", "Tools", "XrmToolBox", "XrmToolBox.Cli.exe"),
    path.join("C:\\", "XrmToolBox", "XrmToolBox.Cli.exe"),
  ];
}

/**
 * Finds the CLI: the config's "cli", then the XTB_CLI variable, then the install locations, then
 * `xtb` on PATH (the shim the setup writes).
 * @param {{ cli?: string }} config the checked config
 * @param {{ env: Record<string, string | undefined>, home: string, exists: (file: string) => boolean }} where
 * @returns {{ file: string, source: string } | null} null when none is found
 */
export function resolveCli(config, where) {
  if (config.cli) return { file: config.cli, source: "deploy.config.json" };
  const fromEnv = where.env.XTB_CLI;
  if (fromEnv) return { file: fromEnv, source: "XTB_CLI" };
  const found = cliCandidates(where.home).find((file) => where.exists(file));
  if (found) return { file: found, source: "install location" };
  return null;
}

/**
 * The XrmToolBox connection name: the config's "connection", then XTB_CONNECTION.
 * @param {{ connection?: string }} config the checked config
 * @param {Record<string, string | undefined>} env the environment
 * @returns {string | null} null when neither is set
 */
export function resolveConnection(config, env) {
  return config.connection ?? env.XTB_CONNECTION ?? null;
}

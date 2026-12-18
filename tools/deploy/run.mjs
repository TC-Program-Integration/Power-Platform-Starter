/**
 * Prints and runs the commands of the deploy plan, one step at a time, stopping at the first failure.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { writeZip } from "../release/zip.mjs";

/**
 * One argument as the shell (cmd.exe on Windows, sh elsewhere) should read it: quoted when it has
 * anything but plain characters.
 * @param {string} arg
 * @returns {string}
 */
export function quoteArg(arg) {
  return /^[A-Za-z0-9_.,:=+@%/\\-]+$/.test(arg) ? arg : `"${arg}"`;
}

/**
 * The command as a line someone can read or paste: the file and its arguments, with "(in <dir>)"
 * when it runs outside the project root.
 * @param {object} command a command of the plan
 * @returns {string}
 */
export function describeCommand(command) {
  if (command.kind === "zip") return `zip ${command.files.join(" ")} -> ${command.zipFile}  (in ${command.dir})`;
  const line = [command.file, ...command.args].map(quoteArg).join(" ");
  return command.dir === "." ? line : `${line}  (in ${command.dir})`;
}

/**
 * Runs one command of the plan.
 * @param {object} command a command of the plan
 * @param {string} root the project folder
 * @returns {{ ok: boolean, message: string }} message says what went wrong, when it did
 */
export function runCommand(command, root) {
  const cwd = path.join(root, command.dir);
  if (command.kind === "zip") return writeFunctionZip(command, root);
  const line = [command.file, ...command.args].map(quoteArg).join(" ");
  // shell: true so that pnpm, az and uv (which are .cmd launchers on Windows) are found
  const result = spawnSync(line, { cwd, shell: true, stdio: "inherit" });
  if (result.error) return { ok: false, message: result.error.message };
  if (result.status !== 0) return { ok: false, message: `exited with code ${result.status}` };
  return { ok: true, message: "" };
}

/**
 * Writes the function app's zip (dist/main.js, its map, host.json, package.json) into tools/.out.
 * @param {{ dir: string, files: string[], zipFile: string }} command the zip command of the plan
 * @param {string} root the project folder
 * @returns {{ ok: boolean, message: string }}
 */
export function writeFunctionZip(command, root) {
  const folder = path.join(root, command.dir);
  const missing = command.files.filter((file) => !fs.existsSync(path.join(folder, file)));
  if (missing.length)
    return { ok: false, message: `missing ${missing.join(", ")} in ${command.dir}: the build did not produce them` };
  const entries = command.files.map((file) => ({ name: file, data: fs.readFileSync(path.join(folder, file)) }));
  writeZip(path.join(root, command.zipFile), "", entries);
  return { ok: true, message: "" };
}

/**
 * Runs the plan's steps in order. A dry run only prints them.
 * @param {{ name: string, commands: object[] }[]} plan
 * @param {{ root: string, dryRun: boolean, log: (line: string) => void, execute?: (command: object, root: string) => { ok: boolean, message: string } }} options
 * @returns {{ ok: true } | { ok: false, step: string, command: string, message: string }}
 */
export function runSteps(plan, { root, dryRun, log, execute = runCommand }) {
  for (const step of plan) {
    log(`\n== ${step.name}`);
    for (const command of step.commands) {
      const line = describeCommand(command);
      log(`  ${dryRun ? "would run" : "running"}: ${line}`);
      if (dryRun) continue;
      const result = execute(command, root);
      if (!result.ok) return { ok: false, step: step.name, command: line, message: result.message };
    }
  }
  return { ok: true };
}

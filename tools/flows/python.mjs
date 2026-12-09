#!/usr/bin/env node
/**
 * Runs the Python checks of the flows (pnpm format:flows, lint:flows, test:flows) on flows/. flowkit itself is the
 * power-flowkit package, checked in its own repository.
 *
 *   node tools/flows/python.mjs format         black
 *   node tools/flows/python.mjs format:check   black --check
 *   node tools/flows/python.mjs lint [--fix]   ruff check
 *   node tools/flows/python.mjs test           unittest
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The test suites: where unittest starts looking and the folder it imports from. */
export const flowSuites = [
  { start: "flows", top: "flows" },
];

/** The folders with Python code. */
const sourceFolders = ["flows"];

/**
 * The commands for `task`, run in `dir`: each is the argument list of `uv run`. `extra` (the rest of the command
 * line, such as `--fix` for lint) goes to black or ruff.
 */
export function commandsFor(task, dir, extra = []) {
  const present = (folder) => fs.existsSync(path.join(dir, folder));
  const folders = sourceFolders.filter(present);
  if (task === "format") return [["black", ...extra, ...folders]];
  if (task === "format:check") return [["black", "--check", ...extra, ...folders]];
  if (task === "lint") return [["ruff", "check", ...extra, ...folders]];
  if (task === "test")
    return flowSuites
      .filter((suite) => present(suite.start))
      .map((suite) => ["python", "-m", "unittest", "discover", "-s", suite.start, "-t", suite.top, "-p", "test_*.py"]);
  throw new Error(`Unknown task "${task}": format, format:check, lint or test.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    for (const args of commandsFor(process.argv[2], process.cwd(), process.argv.slice(3))) {
      const result = spawnSync("uv", ["run", ...args], { stdio: "inherit" });
      if (result.status !== 0) process.exit(result.status ?? 1);
    }
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}

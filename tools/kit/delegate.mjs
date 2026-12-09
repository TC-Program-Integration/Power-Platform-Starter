/**
 * An update is run by the project's own copy of the updater, which is the old one. When the
 * starter's updater differs, the update is handed to it (KIT_PROJECT tells it which project), so
 * what a new kit version changes in the update itself applies on that same update.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { hashFile, kitFiles } from "./files.mjs";

/** tools/kit.mjs and tools/kit/*: the updater, hashed the way kit files are (CRLF like LF). */
const updater = (root) => ({
  ...kitFiles(root, ["tools/kit/"]),
  "tools/kit.mjs": hashFile(path.join(root, "tools", "kit.mjs")),
});

/**
 * Runs the starter's updater on the project when it differs from the project's and this is not
 * already the starter's updater. Returns its exit code, or undefined when this updater is the one.
 */
export function runStarterUpdater(source, projectDir, args, env = process.env) {
  if (env.KIT_PROJECT) return undefined;
  const mine = updater(projectDir);
  const theirs = updater(source);
  const keys = new Set([...Object.keys(mine), ...Object.keys(theirs)]);
  if ([...keys].every((key) => mine[key] === theirs[key])) return undefined;
  console.log(`kit: the starter's updater is newer; running ${path.join(source, "tools", "kit.mjs")}`);
  try {
    execFileSync(process.execPath, [path.join(source, "tools", "kit.mjs"), ...args], {
      cwd: projectDir,
      stdio: "inherit",
      env: { ...env, KIT_PROJECT: projectDir },
    });
    return 0;
  } catch (error) {
    return error.status ?? 1;
  }
}

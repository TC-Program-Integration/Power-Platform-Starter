/**
 * The kit's files: which project files belong to it (kit.json "include", minus "exclude") and a
 * hash of each, with line endings normalized so a Windows checkout hashes like a Linux one.
 */
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { skippedDirs } from "../release/files.mjs";

export const kitFileName = "kit.json";

/** Writes a project's kit.json, formatted the way Prettier formats it, so the project's pnpm check passes. */
export function writeKit(root, record) {
  fs.writeFileSync(path.join(root, kitFileName), `${JSON.stringify(record, null, 2)}\n`);
  try {
    execSync(`pnpm exec prettier --write "${kitFileName}"`, { cwd: root, stdio: "ignore" });
  } catch {
    // Formatting is a courtesy: kit.json is written either way.
  }
}

/** Reads a project's kit.json; null when it has none. */
export function readKit(root) {
  const file = path.join(root, kitFileName);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

/** Hash of a file's text with CRLF turned into LF; null when the file does not exist. */
export function hashFile(file) {
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file).toString("binary").replace(/\r\n/g, "\n");
  return createHash("sha256").update(text, "binary").digest("hex").slice(0, 16);
}

/** True when `file` (forward slashes) is `entry` or inside `entry/` (an entry ending in "/"). */
const covers = (entry, file) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry);

function walk(root, dir, keep = (name) => !name.endsWith(".kit-new") && !name.endsWith(".push-new")) {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) return [];
  if (fs.statSync(full).isFile()) return [dir];
  return fs.readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return skippedDirs.has(entry.name) ? [] : walk(root, `${dir}${entry.name}/`, keep);
    return entry.isFile() && keep(entry.name) ? [`${dir}${entry.name}`] : [];
  });
}

/** The kit files of the project at `root`: { "<path>": hash }, paths with forward slashes, sorted. */
export function kitFiles(root, include, exclude = []) {
  const files = include.flatMap((entry) => walk(root, entry)).filter((file) => !exclude.some((e) => covers(e, file)));
  return Object.fromEntries([...new Set(files)].sort().map((file) => [file, hashFile(path.join(root, file))]));
}

/** True when `file` is excluded by `exclude`. */
export const isExcluded = (exclude, file) => exclude.some((entry) => covers(entry, file));

/** The <file>.kit-new files left by an update, waiting to be merged by hand. */
export const pendingMerges = (root, include) => [
  ...new Set(
    include.flatMap((entry) =>
      walk(root, entry.endsWith("/") ? entry : `${path.posix.dirname(entry)}/`, (n) => n.endsWith(".kit-new")),
    ),
  ),
];

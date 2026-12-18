/**
 * The files that make up the project, for `pnpm release`: what git tracks plus new files git
 * does not ignore. Without git, every file except the usual generated and installed folders.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** Folders that are installed, generated or local, never part of a release. */
export const skippedDirs = new Set([
  ".git",
  "node_modules",
  ".venv",
  "dist",
  "site",
  "release",
  "__pycache__",
  "out",
  ".out",
  ".report",
  ".results",
  ".coverage",
]);

/** Folders skipped only at the project root: the release and docs site outputs (tools/release/ is kit code). */
export const rootOnlyDirs = new Set(["release", "site"]);

/** Whether a folder named `name` is skipped; `atRoot` is true for a folder directly under the project root. */
export function skipsDir(name, atRoot) {
  return skippedDirs.has(name) && (atRoot || !rootOnlyDirs.has(name));
}

function walk(root, dir = "") {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.join(dir, entry.name);
    if (entry.name === ".git") return [];
    if (entry.isDirectory()) return skipsDir(entry.name, dir === "") ? [] : walk(root, relative);
    return entry.isFile() && !entry.name.endsWith(".log") ? [relative] : [];
  });
}

/** Project-relative paths of the files to release, sorted. */
export function projectFiles(root) {
  let listed;
  try {
    const tracked = execFileSync("git", ["ls-files", "--recurse-submodules", "-z"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split("\0")
      .filter(Boolean);
    const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard", "-z"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split("\0")
      .filter(Boolean);
    listed = [...new Set([...tracked, ...untracked])];
  } catch {
    listed = walk(root);
  }
  // Deleted but not yet committed files are still listed by git: keep only what exists
  return listed
    .map((file) => file.split("/").join(path.sep))
    .filter((file) => fs.existsSync(path.join(root, file)) && fs.statSync(path.join(root, file)).isFile())
    .sort();
}

/** Copies `files` from `root` into `target`. */
export function copyFiles(root, files, target) {
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(target, file)), { recursive: true });
    fs.copyFileSync(path.join(root, file), path.join(target, file));
  }
}

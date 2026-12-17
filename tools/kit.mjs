#!/usr/bin/env node
/**
 * Keeps a project's copy of the shared kit (tools, the flow build, tests, configs, shared
 * docs) up to date with the starter, without losing your own changes. The kit files stay in your
 * project, so you can read and change them; kit.json remembers the version you have.
 *
 *   pnpm kit:status                       which kit files you changed, and merges left to do
 *   pnpm kit:update <starter folder>      take the kit from a newer starter (a checkout, or its
 *                                         unzipped release); --dry-run shows what would happen
 *   ... --base <older starter folder>     first update only: the starter your project was made
 *                                         from, so files you never changed are updated, not flagged
 *   pnpm kit:push <starter folder>        the other way: copy the kit files you changed here into
 *                                         the starter checkout (it never commits); --dry-run previews
 *   pnpm kit:push --pr                    same, but as a branch + pull request on the starter's git
 *                                         repo (KIT_STARTER_REPO or kit.json "starterRepo")
 *   node tools/kit.mjs hook               the pre-push hook: lists kit changes (KIT_AUTOPUSH or
 *                                         kit.json "autopush": 1 copies them into the local starter,
 *                                         "pr" opens a pull request; see update-the-kit.md)
 *
 * In the starter itself, kit.json lists what the kit is ("include", "exclude", "packageJson").
 * In a project, kit.json also has "files": the kit as installed; your own "exclude" is kept.
 */
import { execFileSync, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { projectDir as here } from "./features.mjs";
import { runStarterUpdater } from "./kit/delegate.mjs";
import { diagnose } from "./kit/doctor.mjs";
import { hashFile, isExcluded, kitFiles, pendingMerges, readKit, writeKit } from "./kit/files.mjs";
import { rewriteKitImports } from "./kit/imports.mjs";
import { dropPackageSources, updatePackageJson } from "./kit/package.mjs";
import { updateFlowkit } from "./kit/pyproject.mjs";
import { describe, plan } from "./kit/plan.mjs";
import { runPushPr } from "./kit/pr.mjs";
import { runHook, runPush, starterRepo } from "./kit/push.mjs";

/** The project: this script's own, unless the starter's updater runs on a project (kit/delegate.mjs). */
const projectDir = process.env.KIT_PROJECT ? path.resolve(process.env.KIT_PROJECT) : here;

const [command, sourceArg, ...rest] = process.argv.slice(2).filter((arg) => arg !== "--");
const dryRun = rest.includes("--dry-run") || sourceArg === "--dry-run";
const baseArg = rest.includes("--base") ? rest[rest.indexOf("--base") + 1] : undefined;
const kit = readKit(projectDir);

if (command === "status") {
  if (!kit) {
    console.log("No kit.json: this project does not track the kit. Run pnpm kit:update <starter folder> once.");
    process.exit(0);
  }
  if (!kit.files) {
    const files = kitFiles(projectDir, kit.include, kit.exclude);
    console.log(`This project is the kit source: ${Object.keys(files).length} files (see kit.json).`);
    process.exit(0);
  }
  const changed = Object.entries(kit.files).filter(([file, hash]) => hashFile(path.join(projectDir, file)) !== hash);
  console.log(`Kit ${kit.version} from ${kit.source}. ${changed.length} kit file(s) differ from it:`);
  for (const [file] of changed)
    console.log(`  ${fs.existsSync(path.join(projectDir, file)) ? "changed" : "deleted"}  ${file}`);
  for (const file of pendingMerges(projectDir, kit.include ?? [])) console.log(`  to merge ${file}`);
  process.exit(0);
}

if (command === "doctor") {
  const issues = diagnose(projectDir);
  process.exit(issues.length ? 1 : 0);
}

if (command === "hook") {
  try {
    runHook(projectDir);
  } catch (error) {
    console.warn(`kit: hook skipped (${error.message})`);
  }
  process.exit(0);
}
const viaPr = command === "push" && [sourceArg, ...rest].includes("--pr");
const target = [sourceArg, ...rest].find((arg) => arg && !arg.startsWith("--"));
if (!["update", "push"].includes(command) || (!target && !(viaPr && starterRepo(kit)))) {
  console.error(
    "Usage: pnpm kit:status | pnpm kit:doctor | pnpm kit:update <starter folder> [--dry-run] [--base <older starter>]" +
      " | pnpm kit:push <starter folder> [--dry-run] | pnpm kit:push [<starter git url>] --pr [--dry-run]",
  );
  process.exit(1);
}
if (command === "push") {
  if (!kit?.files) {
    console.error(
      "kit:push is for a project made from the starter (kit.json with files). The starter is the kit source.",
    );
    process.exit(1);
  }
  if (viaPr) runPushPr(projectDir, kit, target ?? starterRepo(kit), dryRun);
  else runPush(projectDir, kit, path.resolve(target), dryRun);
  process.exit(0);
}
const source = path.resolve(target);
if (source === path.resolve(projectDir)) {
  console.error(
    `Cannot update kit from this project: point at the starter folder (e.g. ..${path.sep}Power-Platform-Starter).`,
  );
  process.exit(1);
}
if (fs.existsSync(path.join(source, ".git"))) {
  try {
    const branch = execFileSync("git", ["-C", source, "branch", "--show-current"], { encoding: "utf8" }).trim();
    if (branch && branch !== "main" && !rest.includes("--force")) {
      console.error(
        `The starter at ${source} is on branch '${branch}', not 'main'.\n` +
          `Switch it to 'main' or pass --force to update from this branch anyway.`,
      );
      process.exit(1);
    }
  } catch {
    // Not a readable git checkout: the branch check is skipped.
  }
}
const sourceKit = readKit(source);
if (!sourceKit?.include) {
  console.error(`${source} has no kit.json with "include": point at the starter's folder (or its unzipped release).`);
  process.exit(1);
}
const absolute = (arg) => (arg === target ? source : arg === baseArg ? path.resolve(arg) : arg);
const delegated = runStarterUpdater(source, projectDir, [command, ...[sourceArg, ...rest].map(absolute)]);
if (delegated !== undefined) process.exit(delegated);
const exclude = kit?.exclude ?? [];
const next = kitFiles(source, sourceKit.include, sourceKit.exclude);
const firstBase = baseArg && kitFiles(path.resolve(baseArg), sourceKit.include, sourceKit.exclude);
const base = Object.keys(kit?.files ?? {}).length ? kit.files : (firstBase ?? {});
const local = Object.fromEntries(
  [...new Set([...Object.keys(next), ...Object.keys(base)])].map((f) => [f, hashFile(path.join(projectDir, f))]),
);
const actions = plan(base, local, next, exclude, isExcluded);
const version = JSON.parse(fs.readFileSync(path.join(source, "package.json"), "utf8")).version;

for (const { file, action } of actions.filter((a) => a.action !== "same")) {
  console.log(`  ${action.padEnd(12)} ${file}${action === "conflict" ? " (see .kit-new)" : ""}`);
  if (dryRun) continue;
  const from = path.join(source, file);
  const to = path.join(projectDir, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (action === "add" || action === "update") fs.copyFileSync(from, to);
  if (action === "conflict") fs.copyFileSync(from, `${to}.kit-new`);
  if (action === "remove") fs.rmSync(to);
}
if (!dryRun) {
  const written = actions.filter((a) => a.action === "add" || a.action === "update").map((a) => a.file);
  if (written.length) {
    try {
      execSync(`pnpm exec prettier --write ${written.map((f) => `"${f}"`).join(" ")}`, {
        cwd: projectDir,
        stdio: "ignore",
      });
    } catch {
      // Formatting is a courtesy: the files are written either way, and the commit hook formats them.
    }
  }
}
const count = (name) => actions.filter((a) => a.action === name).length;
for (const [name, text] of Object.entries(describe)) if (count(name)) console.log(`${count(name)} ${text}`);
const packageChanges = updatePackageJson(projectDir, source, sourceKit, kit, dryRun);
rewriteKitImports(projectDir, dryRun);
dropPackageSources(projectDir, source, dryRun);
const pythonChanges = updateFlowkit(projectDir, source, sourceKit, dryRun);

if (dryRun) {
  console.log(`\nDry run: nothing was written. Kit ${version} from ${source}.`);
  process.exit(0);
}
const files = Object.fromEntries(Object.entries(next).filter(([file]) => !isExcluded(exclude, file)));
const own = Object.fromEntries(
  ["starter", "starterRepo", "autopush", "packageJsonKeep"]
    .filter((key) => kit && key in kit)
    .map((key) => [key, kit[key]]),
);
const record = { source: path.basename(source), version, include: sourceKit.include, exclude, ...own, files };
writeKit(projectDir, record);
const installs = [packageChanges.length && "pnpm install", pythonChanges.length && "uv sync"].filter(Boolean);
console.log(`\nKit ${version} installed. Run ${[...installs, "pnpm check"].join(", then ")}.`);

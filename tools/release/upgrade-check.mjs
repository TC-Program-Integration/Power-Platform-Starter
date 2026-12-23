#!/usr/bin/env node
/**
 * Simulates the upgrade a project goes through, before a version is bumped: a project made from the
 * previous release (the highest v* tag), its kit recorded as a real project records it, then the
 * update from this starter's working tree, then install and pnpm check in that project. A release
 * that passes the starter's own checks can still break the projects that upgrade to it.
 *
 *   pnpm release:upgrade-check           the check (several minutes); pnpm version runs it first
 *   pnpm release:upgrade-check --keep    leaves the temporary folder and prints its path
 *   pnpm version patch --ignore-scripts  the emergency bypass: skips the check (then tag by hand if needed)
 *
 * Exits 1 at the first failing step, so pnpm version does not bump the version.
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isKitNew, previousTag, recordProblem, reportsConflict } from "./upgrade-rules.mjs";

const starter = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { name } = JSON.parse(fs.readFileSync(path.join(starter, "package.json"), "utf8"));
const keep = process.argv.includes("--keep");
const env = { ...process.env, CI: "true" };

/** A step that failed: which step, and why. */
class StepFailure extends Error {
  constructor(label, reason) {
    super(reason);
    this.label = label;
  }
}

/** Runs a shell command in `cwd` and throws when it fails; `capture` keeps its output (and shows it). */
function sh(command, cwd, capture = false) {
  const result = spawnSync(command, {
    cwd,
    shell: true,
    env,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    maxBuffer: 256 * 1024 * 1024,
  });
  const output = capture ? `${result.stdout}${result.stderr}` : "";
  if (capture) process.stdout.write(output);
  if (result.status !== 0) throw new Error(`\`${command}\` exited with ${result.status ?? result.signal}`);
  return output;
}

/** Puts the tree of `tag` (what git tracks at that tag, without .git) into `dest`. */
function extract(tag, dest) {
  fs.mkdirSync(dest, { recursive: true });
  sh(`git archive --format=tar ${tag} | tar -x -C "${dest}"`, starter);
}

/** Every <file>.kit-new under `dir`, skipping installed folders. */
function kitNewFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name === ".git" ? [] : kitNewFiles(full);
    return isKitNew(entry.name) ? [full] : [];
  });
}

/** Runs one step: prints its header and, when it passes, its summary line with the seconds it took. */
function step(label, action) {
  console.log(`\n== ${label}`);
  const started = Date.now();
  try {
    action();
  } catch (error) {
    throw new StepFailure(label, error.message);
  }
  console.log(`- ${label}: passed in ${Math.round((Date.now() - started) / 100) / 10} s`);
}

/** The steps of the upgrade from `tag` to the working tree, in the project's temporary folder `work`. */
function upgrade(tag, work) {
  const project = path.join(work, "project");
  step(`Copy ${tag}`, () => extract(tag, project));
  step("Install the copy", () => sh("pnpm install --no-frozen-lockfile", project));
  step(`Record the kit of ${tag}`, () => {
    const pristine = path.join(work, `starter-${tag}`);
    extract(tag, pristine);
    sh(`node tools/kit.mjs update "${pristine}"`, project);
    const problem = recordProblem(JSON.parse(fs.readFileSync(path.join(project, "kit.json"), "utf8")));
    if (problem) throw new Error(problem);
  });
  step("Upgrade to the working tree", () => {
    const output = sh(`node tools/kit.mjs update "${starter}" --force`, project, true);
    if (reportsConflict(output)) throw new Error("the update reports a conflict (see the output above)");
    const left = kitNewFiles(project).map((file) => path.relative(project, file));
    if (left.length) throw new Error(`conflict files left: ${left.join(", ")}`);
  });
  // The example feature and its tests are the project's own (not kit files): take the working tree's, as its owner
  // would, so a new showcase panel arrives with the test that covers it
  step("Take the example feature and its tests", () => {
    const feature = path.join("src", "features", "quick-task");
    fs.rmSync(path.join(project, feature), { recursive: true, force: true });
    fs.cpSync(path.join(starter, feature), path.join(project, feature), { recursive: true });
    const tests = path.join(starter, "test", "unit");
    for (const file of fs.readdirSync(tests).filter((name) => name.startsWith("quick-task")))
      fs.copyFileSync(path.join(tests, file), path.join(project, "test", "unit", file));
  });
  step("Install the upgraded project", () => {
    // The kit packages come from npm and PyPI, at the versions the working tree's starter uses
    sh("pnpm install --no-frozen-lockfile", project);
    sh("uv sync", project);
  });
  step("Check the upgraded project", () => sh("pnpm check", project));
}

const tags = execFileSync("git", ["tag", "--sort=-v:refname", "--list", "v*"], {
  cwd: starter,
  encoding: "utf8",
});
const tag = previousTag(tags);
if (!tag) {
  console.log("No previous release (no v* tag yet): nothing to upgrade from. Passed.");
  process.exit(0);
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), `${name}-upgrade-`));
console.log(`Upgrade check from ${tag} to the working tree, in ${work}`);
try {
  upgrade(tag, work);
  console.log(`\nUpgrade from ${tag} to the working tree: passed`);
} catch (error) {
  const label = error instanceof StepFailure ? error.label : "Setup";
  console.error(`\n${label} failed: ${error.message}`);
  console.error("The version was not bumped.");
  process.exitCode = 1;
} finally {
  if (keep) console.log(`Kept for debugging: ${work}`);
  else fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
}

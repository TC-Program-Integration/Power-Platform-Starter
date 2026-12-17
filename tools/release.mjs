#!/usr/bin/env node
/**
 * Makes a release zip of the project after checking it from a clean copy, the way a new
 * teammate would get it: fresh install, every check, the browser tests and the build.
 *
 *   pnpm release              release/<name>-<version>.zip and release/<name>-<version>.md
 *   pnpm release --skip-e2e   without the browser tests (when no browser is installed)
 *   pnpm release --no-check   zip only; the notes say it was not checked
 *
 * The version is the one in package.json: change it first with `pnpm version patch|minor|major`.
 * Nothing is zipped if a check fails. The zip holds the project's files (what git tracks plus new
 * files it does not ignore), never node_modules, dist or other generated folders.
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { projectDir } from "./features.mjs";
import { copyFiles, projectFiles } from "./release/files.mjs";
import { writeZip } from "./release/zip.mjs";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const skipE2e = args.includes("--skip-e2e");
const noCheck = args.includes("--no-check");
const { name, version } = JSON.parse(fs.readFileSync(path.join(projectDir, "package.json"), "utf8"));
const release = `${name}-${version}`;
const outDir = path.join(projectDir, "release");

/** The commit the release is made from, "+ changes" when files differ from it; "" outside git. */
function commit() {
  try {
    const run = (...gitArgs) => execFileSync("git", gitArgs, { cwd: projectDir, encoding: "utf8" }).trim();
    return `${run("rev-parse", "--short", "HEAD")}${run("status", "--porcelain") ? " + uncommitted changes" : ""}`;
  } catch {
    return "";
  }
}

/** The temporary folder holding the clean copy, removed when the release ends either way. */
let work = "";

/** Runs one step in the clean copy; stops the release (and removes the copy) when it fails. */
function step(label, command, cwd) {
  console.log(`\n== ${label}: ${command}`);
  const started = Date.now();
  const result = spawnSync(command, { cwd, stdio: "inherit", shell: true, env: { ...process.env, CI: "true" } });
  const seconds = Math.round((Date.now() - started) / 1000);
  if (result.status !== 0) {
    console.error(`\n${label} failed. Nothing was zipped. Fix it, then run pnpm release again.`);
    if (work) fs.rmSync(work, { recursive: true, force: true });
    process.exit(1);
  }
  return `- ${label} (\`${command}\`): passed in ${seconds} s`;
}

const files = projectFiles(projectDir);
const steps = [];
if (noCheck) {
  steps.push("- Not checked: made with --no-check");
} else {
  work = fs.mkdtempSync(path.join(os.tmpdir(), `${name}-release-`));
  const copy = path.join(work, name);
  copyFiles(projectDir, files, copy);
  console.log(`Checking a clean copy of ${files.length} files in ${copy}`);
  steps.push(step("Install", "pnpm install --frozen-lockfile", copy));
  steps.push(step("All checks", "pnpm check", copy));
  // A project with Azure Functions (a check:functions script) checks them too, as its CI does.
  const copyScripts = JSON.parse(fs.readFileSync(path.join(copy, "package.json"), "utf8")).scripts ?? {};
  if (copyScripts["check:functions"]) steps.push(step("Functions", "pnpm check:functions", copy));
  if (skipE2e) steps.push("- Browser tests: skipped (--skip-e2e)");
  else steps.push(step("Browser tests", "pnpm test:e2e", copy));
  steps.push(step("Build", "node tools/build.mjs", copy));
  fs.rmSync(work, { recursive: true, force: true });
}

const from = commit();
const notes = [
  `# ${name} ${version}`,
  "",
  `Released ${new Date().toISOString().slice(0, 10)}${from ? ` from commit ${from}` : ""}, ${files.length} files.`,
  "",
  "## Checked from a clean copy",
  "",
  ...steps,
  "",
].join("\n");

const entries = files.map((file) => ({ name: file, data: fs.readFileSync(path.join(projectDir, file)) }));
entries.push({ name: "RELEASE.md", data: Buffer.from(notes) });
fs.mkdirSync(outDir, { recursive: true });
writeZip(path.join(outDir, `${release}.zip`), name, entries);
fs.writeFileSync(path.join(outDir, `${release}.md`), notes);
console.log(`\nWrote release/${release}.zip (${entries.length} files) and release/${release}.md`);

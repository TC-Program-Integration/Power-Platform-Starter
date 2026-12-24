#!/usr/bin/env node
/**
 * Checks the first-feature exercise: the files are your own work, then every quality check passes
 * (https://tc-program-integration.github.io/docs/internal/guide/3-first-feature/first-feature/). Prints what is missing, or "READY".
 *
 *   pnpm first-feature:check [feature-name] [--web | --flow] [--table <table>]
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadConfig, projectDir, resourceSegment } from "./features.mjs";
import { fileChecks } from "./first-feature/checks.mjs";
import { parseFirstFeatureArgs } from "./first-feature/shared.mjs";

let parsed;
try {
  parsed = parseFirstFeatureArgs(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error("Usage: pnpm first-feature:check [feature-name] [--web | --flow] [--table <table>]");
  process.exit(1);
}
const { name, part, table } = parsed;

/** Runs a pnpm script; shows the end of its output when it fails. */
function runScript(label, args) {
  process.stdout.write(`  running ${label} ... `);
  const result = spawnSync("pnpm", args, { cwd: projectDir, shell: true, encoding: "utf8" });
  const ok = result.status === 0;
  console.log(ok ? "ok" : "FAILED");
  if (!ok) console.log(`${(result.stdout + result.stderr).trim().split("\n").slice(-25).join("\n")}\n`);
  return { name: `${label} passes`, ok, hint: `run: pnpm ${args.join(" ")}` };
}

function show(checks) {
  for (const { name: title, ok, hint } of checks)
    console.log(`  ${ok ? "ok  " : "TODO"} ${title}${ok ? "" : `\n         -> ${hint}`}`);
}

const heading =
  part === "flow"
    ? "First feature (part 2: alert flow)"
    : part === "web"
      ? `First feature (part 1: web resource): ${name}`
      : `First feature: ${name}`;
console.log(`${heading}\n\nYour files`);
const files = fileChecks(projectDir, name, { part, table });
show(files);
const results = [...files];

if (files.every((check) => check.ok)) {
  console.log("\nQuality checks (a minute or two)");
  const checkWeb = part === "all" || part === "web";
  const checkFlow = part === "all" || part === "flow";
  const scripts = [
    ...(checkWeb
      ? [
          ["formatting", ["format:check"]],
          ["the linter", ["lint"]],
          ["the type check", ["type-check"]],
          ["the tests and coverage", ["test:coverage"]],
          ["the browser test of your feature", ["exec", "playwright", "test", name]],
        ]
      : []),
    ...(checkFlow
      ? [
          ["the flow checks and tests", ["check:flows"]],
          ["the flow build", ["flows:build"]],
        ]
      : []),
  ];
  for (const [label, args] of scripts) results.push(runScript(label, args));
  if (checkWeb) {
    const prefix = (await loadConfig()).prefix;
    results.push(runScript("the build", ["exec", "node", "tools/build.mjs"]));
    const built = path.join(projectDir, "dist", `${prefix}_${resourceSegment(name)}_page.js`);
    results.push({ name: "the build produced the page", ok: fs.existsSync(built), hint: "run: pnpm build" });
  }
} else {
  console.log("\nFix the TODO lines above first; the quality checks run after that.");
}

const todo = results.filter((check) => !check.ok);
console.log(
  todo.length === 0
    ? `\nREADY. ${results.length} checks passed.\nShow this output to your mentor, and ask for the review and the deploy to dev.`
    : `\nNOT READY: ${todo.length} of ${results.length} checks left.`,
);
process.exit(todo.length === 0 ? 0 : 1);

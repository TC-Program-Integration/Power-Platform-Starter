#!/usr/bin/env node
/**
 * Checks that what the last builds produced is in the environment, read-only through pac:
 * every web resource of dist/deploy.json, every command button it describes, and every flow of
 * flows/out/flows.json (and that the flow is on). Environment variables of the project that have no
 * value in the environment are warnings (they run on their default): set a value before a release.
 *
 *   pnpm dv:verify                      against the environment pac is signed in to
 *   pnpm dv:verify --flows              flows only (needs flows/out/flows.json, not dist/deploy.json)
 *   pnpm dv:verify --env <org url>      against another one
 *
 * Run `pnpm build` (and `pnpm flows:build` for flows) first. It cannot see whether a web
 * resource was published; after an upload, Publish all customizations is still yours.
 */
import fs from "node:fs";
import path from "node:path";
import { projectDir } from "./features.mjs";
import { pacFetch } from "./pac.mjs";
import { queries, verdicts } from "./verify/checks.mjs";
import { envScope, envSummary } from "./verify/env-values.mjs";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const flowsOnly = args.includes("--flows");
const envIndex = args.indexOf("--env");
const environment = envIndex === -1 ? undefined : args[envIndex + 1];

const flowsFile = path.join(projectDir, "flows", "out", "flows.json");
const flows = fs.existsSync(flowsFile) ? JSON.parse(fs.readFileSync(flowsFile, "utf8")) : [];
const deployFile = path.join(projectDir, "dist", "deploy.json");
let deploy;
if (flowsOnly) {
  if (!flows.length) {
    console.error("flows/out/flows.json not found (or empty). Run pnpm flows:build first.");
    process.exit(1);
  }
  deploy = { webResources: [], commands: [] };
} else {
  if (!fs.existsSync(deployFile)) {
    console.error("dist/deploy.json not found. Run pnpm build first (or pass --flows to check flows only).");
    process.exit(1);
  }
  deploy = JSON.parse(fs.readFileSync(deployFile, "utf8"));
}

const outputs = {};
try {
  await Promise.all(
    Object.entries(queries(deploy, flows, envScope(projectDir))).map(async ([key, xml]) => {
      outputs[key] = await pacFetch(xml, { environment });
    }),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

const results = verdicts(deploy, flows, outputs);
const mark = (ok) => (ok === true ? "ok " : ok === false ? "NO " : ok === "warn" ? " ! " : " ? ");
for (const r of results) console.log(`${mark(r.ok)} ${r.kind.padEnd(15)} ${r.name.padEnd(45)} ${r.detail}`);
for (const [key, output] of Object.entries(outputs))
  if (!output.ok) console.error(`\nThe ${key} query failed:\n${output.output}`);
if (!flows.length) console.log("\nNo flows/out/flows.json: run pnpm flows:build to check flows too.");
const defaults = results.filter((r) => r.ok === "warn").length;
const summary = envSummary(defaults);
if (summary) console.log(`\n${summary}`);
// Warnings do not fail the check; only missing or unknown items do.
const missing = results.filter((r) => r.kind !== "warning" && r.ok !== true).length;
console.log(
  missing ? `\n${missing} item(s) need attention.` : "\nEverything the build produced is in the environment.",
);
process.exit(missing ? 1 : 0);

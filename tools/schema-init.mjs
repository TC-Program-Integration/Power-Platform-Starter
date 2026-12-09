#!/usr/bin/env node
/**
 * pnpm schema:init: starts the project's schema/ folder from tools/templates/schema/, with the
 * prefix of flows/solution.json, a new project id, and a solution of its own for the tables.
 * Refuses to touch an existing schema/ folder.
 *
 *   pnpm schema:init                  the key is the project folder's name
 *   pnpm schema:init --key nsep       choose the key (lower-case letters, digits, dashes)
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectDir = process.cwd();
const templateDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "templates", "schema");
const option = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};

const target = path.join(projectDir, "schema");
if (fs.existsSync(target)) {
  console.error("schema/ already exists: nothing was changed.");
  process.exit(1);
}
const solutionFile = path.join(projectDir, "flows", "solution.json");
if (!fs.existsSync(solutionFile)) {
  console.error("flows/solution.json is missing: the schema reads the publisher and its prefixes from it.");
  process.exit(1);
}
const flows = JSON.parse(fs.readFileSync(solutionFile, "utf8"));
const key = (option("key") ?? path.basename(projectDir)).toLowerCase().replace(/[^a-z0-9-]/g, "-");
const solution = /Flows$/.test(flows.uniqueName)
  ? flows.uniqueName.replace(/Flows$/, "Tables")
  : `${flows.uniqueName}Tables`;
const values = { __PREFIX__: flows.prefix, __ID__: option("id") ?? randomUUID(), __KEY__: key, __SOLUTION__: solution };

fs.mkdirSync(target);
for (const name of fs.readdirSync(templateDir)) {
  let text = fs.readFileSync(path.join(templateDir, name), "utf8");
  for (const [placeholder, value] of Object.entries(values)) text = text.replaceAll(placeholder, value);
  fs.writeFileSync(path.join(target, name), text);
}
console.log(`Created schema/ (key "${key}", solution ${solution}, prefix ${flows.prefix}).`);
console.log(
  "Next: edit schema/, then pnpm schema:build (or pnpm build) and push dist/schema.json with Schema as Code.",
);

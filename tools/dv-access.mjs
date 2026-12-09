#!/usr/bin/env node
/**
 * Checks that someone can work in the environment, read-only through pac: the user exists and
 * is enabled, has the roles the project needs (directly or through a team), and the project's
 * publisher and solution exist. Run it when a new teammate cannot see or change something.
 *
 *   pnpm dv:access                         yourself (the user pac is signed in as)
 *   pnpm dv:access someone@example.com     another user (needs read access on users and roles)
 *   --roles "System Customizer,Basic User" roles to expect (default: System Customizer)
 *   --env <org url>                        another environment than pac's current one
 */
import fs from "node:fs";
import path from "node:path";
import { loadConfig, projectDir } from "./features.mjs";
import { queries, verdicts } from "./access/checks.mjs";
import { pacFetch } from "./pac.mjs";
import { parseTable } from "./pull/parse.mjs";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const option = (flag) => (args.includes(flag) ? args.splice(args.indexOf(flag), 2)[1] : undefined);
const environment = option("--env");
const roles = (option("--roles") ?? "System Customizer").split(",").map((role) => role.trim());
const email = args[0];

const { prefix } = await loadConfig();
const flowSettings = JSON.parse(fs.readFileSync(path.join(projectDir, "flows", "solution.json"), "utf8"));
const project = { prefix, solution: flowSettings.uniqueName, roles };

const results = {};
try {
  await Promise.all(
    Object.entries(queries(email, project)).map(async ([key, xml]) => {
      const result = await pacFetch(xml, { environment });
      results[key] = result.ok ? parseTable(result.output) : null;
      if (!result.ok) console.error(`The ${key} query failed: ${result.output.split("\n")[0]}`);
    }),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

const mark = (ok) => (ok === true ? "ok " : ok === false ? "NO " : " ? ");
console.log(`Access of ${email ?? "the signed-in user"}:`);
for (const v of verdicts(results, project)) console.log(`${mark(v.ok)} ${v.check.padEnd(32)} ${v.detail}`);

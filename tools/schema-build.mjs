#!/usr/bin/env node
/**
 * pnpm schema:build: type-checks the project, checks schema/ and writes dist/schema.json for the
 * Schema as Code XrmToolBox plugin. Does nothing (and succeeds) when the project has no schema/.
 * Unlike pnpm build it doesn't clear dist/.
 *
 *   pnpm schema:build                  type-check, check, write
 *   pnpm schema:build --no-type-check  skip tsc (faster; pnpm build always type-checks)
 */
import { buildSchema, printProblems } from "./schema/build.mjs";

const projectDir = process.cwd();
try {
  const result = await buildSchema(projectDir, { typeCheck: !process.argv.includes("--no-type-check") });
  if (result.skipped) process.exit(0);
  printProblems(result.problems);
  if (!result.written) {
    console.error("The schema has errors: dist/schema.json was not written.");
    process.exit(1);
  }
  console.log(`Wrote ${result.written}. Push it with Schema as Code in XrmToolBox.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

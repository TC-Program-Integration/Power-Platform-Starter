/**
 * Loads a project's schema/index.ts in Node: esbuild bundles it, with the kit's schema builders
 * and every import, into one module in memory, which is then imported from a data: URL. Nothing is
 * written to disk, and each load sees the files as they are now.
 */
import esbuild from "esbuild";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { aliasesFor } from "../features.mjs";

/** The schema entry point of a project, or null when the project has no schema. */
export function schemaEntry(projectDir) {
  const file = path.join(projectDir, "schema", "index.ts");
  return fs.existsSync(file) ? file : null;
}

/** Type-checks the project (src and schema) with its tsconfig.json. Throws with tsc's output on errors. */
export function typeCheck(projectDir) {
  const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
  try {
    execFileSync(process.execPath, [tsc, "--noEmit", "-p", path.join(projectDir, "tsconfig.json")], {
      cwd: projectDir,
      encoding: "utf8",
      stdio: "pipe",
    });
  } catch (error) {
    throw new Error(`The schema doesn't type-check:\n${error.stdout || error.message}`, { cause: error });
  }
}

/**
 * Bundles and imports the schema. Returns { schema, validate, serialize, formatVersion }: the
 * schema/index.ts default export and the builders' own functions from the same bundle, so they
 * see the same objects (the choice-set symbol must be the same one).
 */
export async function loadSchema(projectDir) {
  const entry = schemaEntry(projectDir);
  if (!entry) throw new Error("This project has no schema/index.ts.");
  const contents = [
    `import schema from ${JSON.stringify(entry.replaceAll("\\", "/"))};`,
    'export { validate, serialize, FORMAT_VERSION } from "@schema-dsl";',
    "export { schema };",
  ].join("\n");
  const result = await esbuild.build({
    stdin: { contents, resolveDir: projectDir, loader: "ts", sourcefile: "schema-entry.ts" },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
    logLevel: "silent",
    alias: aliasesFor(projectDir),
  });
  const code = result.outputFiles[0].text;
  const module = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  if (module.schema?.kind !== "schema")
    throw new Error("schema/index.ts must `export default defineSchema(project, { tables: [...] })`.");
  return {
    schema: module.schema,
    validate: module.validate,
    serialize: module.serialize,
    formatVersion: module.FORMAT_VERSION,
  };
}

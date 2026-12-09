/**
 * Builds dist/schema.json from the project's schema/ folder: loads it, checks it, and writes the
 * file the Schema as Code XrmToolBox plugin reads. A project without schema/ is left alone.
 */
import fs from "node:fs";
import path from "node:path";
import { loadSchema, schemaEntry, typeCheck } from "./load.mjs";

/** The kit version that writes the file: kit.json "version" in a project, package.json in the starter. */
function kitVersion(projectDir) {
  for (const file of ["kit.json", "package.json"]) {
    const full = path.join(projectDir, file);
    if (!fs.existsSync(full)) continue;
    const version = JSON.parse(fs.readFileSync(full, "utf8")).version;
    if (version) return version;
  }
  return "unknown";
}

/** A warning when webresources.config.mjs and flows/solution.json name different prefixes. */
async function prefixWarning(projectDir, schema) {
  const config = path.join(projectDir, "webresources.config.mjs");
  if (!fs.existsSync(config)) return null;
  const { pathToFileURL } = await import("node:url");
  const { default: web } = await import(`${pathToFileURL(config).href}?t=${Date.now()}`);
  const prefix = schema.project.publisher.prefix;
  return web.prefix && web.prefix !== prefix
    ? `webresources.config.mjs uses the prefix "${web.prefix}" and flows/solution.json "${prefix}": use one publisher.`
    : null;
}

/**
 * Builds dist/schema.json. Returns { skipped } when there is no schema, otherwise { problems,
 * written } where written is the file path, or null when errors stopped the build.
 * options.typeCheck runs tsc first (pnpm schema:build); pnpm build has already type-checked.
 */
export async function buildSchema(projectDir, options = {}) {
  if (!schemaEntry(projectDir)) return { skipped: true, problems: [], written: null };
  if (options.typeCheck) typeCheck(projectDir);
  const { schema, validate, serialize } = await loadSchema(projectDir);
  const problems = [...validate(schema)];
  const warning = await prefixWarning(projectDir, schema);
  if (warning) problems.push({ severity: "warning", path: "project.publisher.prefix", message: warning });
  if (problems.some((p) => p.severity === "error")) return { skipped: false, problems, written: null };

  const json = serialize(schema, `power-platform-starter ${kitVersion(projectDir)}`);
  const file = path.join(projectDir, "dist", "schema.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
  return { skipped: false, problems, written: file };
}

/** Prints problems as "error path: message", errors first. */
export function printProblems(problems, log = console) {
  const sorted = [...problems].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1));
  for (const p of sorted) (p.severity === "error" ? log.error : log.warn)(`  ${p.severity} ${p.path}: ${p.message}`);
}

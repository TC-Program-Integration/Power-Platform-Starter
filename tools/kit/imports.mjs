/**
 * The import step of `kit:update`: the core, the UI kit and the schema builders left src/ for the
 * npm package @tc-program-integration/power-kit (kit 2.2.0). A project file that reached them by a
 * relative path ("../../src/ui/scheduler/sample") is rewritten to the short name ("@ui/scheduler/sample"),
 * which points at the package. A path that still finds a file in the project is left as it is.
 */
import fs from "node:fs";
import path from "node:path";

/** The kit folders that moved into the package, by their old place under src/. */
const moved = ["core", "ui", "schema-dsl"];

/** The project folders whose code may import the kit. */
const roots = ["src", "test", "schema"];

/** A relative module specifier after `from`, `import` or `import(`. */
const specifier = /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(["'])(\.\.?\/[^"']*)\2/g;

/** Whether a module path finds a file: as it is, with a TypeScript extension, or as a folder's index. */
function exists(target) {
  const candidates = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"].map((end) => `${target}${end}`);
  return candidates.some((file) => fs.existsSync(file) && fs.statSync(file).isFile());
}

/** The short name for a relative specifier in `file` that pointed into a moved kit folder; null for any other. */
export function shortName(projectDir, file, spec) {
  const target = path.resolve(path.dirname(file), spec);
  const [folder, ...rest] = path.relative(path.join(projectDir, "src"), target).split(path.sep);
  if (!moved.includes(folder) || exists(target)) return null;
  return [`@${folder}`, ...rest].join("/");
}

/** The TypeScript files under `dir`, skipping installed and generated folders. */
function sources(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name.startsWith(".") ? [] : sources(full);
    return /\.(ts|tsx|mts)$/.test(entry.name) ? [full] : [];
  });
}

/**
 * Rewrites the project's relative imports of the moved kit folders to their short names. Returns the
 * files it changed (relative to the project), and prints one line each; writes nothing on a dry run.
 */
export function rewriteKitImports(projectDir, dryRun = false) {
  const changed = [];
  for (const file of roots.flatMap((root) => sources(path.join(projectDir, root)))) {
    const text = fs.readFileSync(file, "utf8");
    const next = text.replace(specifier, (match, lead, quote, spec) => {
      const name = shortName(projectDir, file, spec);
      return name ? `${lead}${quote}${name}${quote}` : match;
    });
    if (next === text) continue;
    const relative = path.relative(projectDir, file).split(path.sep).join("/");
    changed.push(relative);
    console.log(`  imports      ${relative} (now from the kit package)`);
    if (!dryRun) fs.writeFileSync(file, next);
  }
  return changed;
}

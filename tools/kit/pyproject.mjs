/**
 * The Python part of a kit update: flowkit is the PyPI package power-flowkit (since kit 2.4.0; its source is
 * github.com/TC-Program-Integration/power-flowkit). The update copies the starter's pin into the project's
 * pyproject.toml (kit.json "pyproject.dependencies"), rewrites `lib.flowkit` imports to `flowkit`, and removes a copy
 * of flowkit and its templates. It never touches the starter itself.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** The [project] table of a pyproject.toml text, up to the next table. */
const projectTable = (text) => /^\[project\]\s*$([\s\S]*?)(?=^\[|$(?![\s\S]))/m.exec(text)?.[1] ?? "";

/** A requirement's package name, normalized ("Power_Flowkit==1" -> "power-flowkit"). */
const requirementName = (spec) =>
  spec
    .split(/[\s<>=!~;[(]/)[0]
    .toLowerCase()
    .replace(/[._]+/g, "-");

/** The requirements of the [project] dependencies of a pyproject.toml text, as written. */
const dependencyList = (text) =>
  [...(/^dependencies\s*=\s*\[([\s\S]*?)\]/m.exec(projectTable(text))?.[1] ?? "").matchAll(/"([^"]*)"/g)].map(
    ([, spec]) => spec,
  );

/**
 * The starter's own pins of the Python packages its kit.json lists ("pyproject.dependencies"), from the starter's
 * pyproject.toml: { "power-flowkit": "power-flowkit==2.4.0" }. Each must be an exact published version.
 */
export function pythonPins(sourceDir, names = []) {
  const file = path.join(sourceDir, "pyproject.toml");
  const specs = fs.existsSync(file) ? dependencyList(fs.readFileSync(file, "utf8")) : [];
  const pins = {};
  for (const name of names) {
    const spec = specs.find((entry) => requirementName(entry) === requirementName(name));
    if (!spec || !/==\s*\d+\.\d+\.\d+$/.test(spec))
      throw new Error(`kit.json pyproject lists ${name}, but the starter's pyproject.toml does not pin it (==x.y.z).`);
    pins[name] = spec.replace(/\s+/g, "");
  }
  return pins;
}

/**
 * Sets `spec` in the [project] dependencies of a pyproject.toml text: replaces the requirement of the same
 * package, or adds it. Only that one string changes; comments and the layout of the list stay.
 */
export function setDependency(text, spec) {
  const table = /^\[project\]\s*$/m.exec(text);
  if (!table) throw new Error("pyproject.toml has no [project] table.");
  const start = table.index + table[0].length;
  const end = start + projectTable(text).length;
  const body = text.slice(start, end);
  const list = /^dependencies\s*=\s*\[([\s\S]*?)\]/m.exec(body);
  if (!list)
    return `${text.slice(0, start)}\ndependencies = ["${spec}"]${body.startsWith("\n") ? "" : "\n"}${text.slice(start)}`;
  const inner = list[1];
  const same = [...inner.matchAll(/"([^"]*)"/g)].find(([, entry]) => requirementName(entry) === requirementName(spec));
  let next;
  if (same) next = inner.replace(same[0], `"${spec}"`);
  else if (!inner.trim()) next = `"${spec}"`;
  else if (inner.includes("\n")) next = `${inner.replace(/\s*$/, "")}\n  "${spec}",\n`;
  else next = `${inner.replace(/,?\s*$/, "")}, "${spec}"`;
  const listStart = start + list.index;
  const replaced = list[0].replace(`[${inner}]`, `[${next}]`);
  return `${text.slice(0, listStart)}${replaced}${text.slice(listStart + list[0].length)}`;
}

/** Every .py file under `dir`, skipping built, installed and cache folders. */
function pythonFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory())
      return ["out", "__pycache__"].includes(entry.name) || entry.name.startsWith(".") ? [] : pythonFiles(full);
    return entry.name.endsWith(".py") ? [full] : [];
  });
}

/**
 * Rewrites `lib.flowkit` to `flowkit` in the project's flows/ once its copy is gone (a dry run lists them all).
 * Returns the files changed.
 */
export function rewriteFlowkitImports(projectDir, dryRun = false) {
  if (!dryRun && fs.existsSync(path.join(projectDir, "flows", "lib", "flowkit"))) return [];
  const changed = [];
  for (const file of pythonFiles(path.join(projectDir, "flows"))) {
    const text = fs.readFileSync(file, "utf8");
    const next = text.replace(/\blib\.flowkit\b/g, "flowkit");
    if (next === text) continue;
    changed.push(path.relative(projectDir, file).split(path.sep).join("/"));
    if (!dryRun) fs.writeFileSync(file, next);
  }
  if (changed.length) console.log(`  imports      lib.flowkit -> flowkit in ${changed.length} files under flows/`);
  if (changed.length && !dryRun) sortImports(projectDir);
  return changed;
}

/**
 * Sorts the imports of flows/ again: flowkit is now a package of its own, grouped apart from the project's lib.
 * It uses the ruff already installed (--no-sync: the new pin may not be installed yet).
 */
function sortImports(projectDir) {
  try {
    execFileSync("uv", ["run", "--no-sync", "ruff", "check", "--fix", "--select", "I", "--quiet", "flows"], {
      cwd: projectDir,
      stdio: "ignore",
    });
  } catch {
    console.log("  imports      not sorted: run `uv run ruff check --fix flows` after uv sync");
  }
}

/** Whether a test folder holds nothing but its __init__.py and caches. */
const emptyFolder = (dir) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .every((e) =>
      e.isDirectory() ? e.name === "__pycache__" || emptyFolder(path.join(dir, e.name)) : e.name === "__init__.py",
    );

/**
 * Removes a project's copy of flowkit: flows/lib/flowkit and flows/templates (its tests, kit files before 2.4.0,
 * are removed by the update like any file dropped from the kit). Then the test folders left with only their
 * __init__.py (a folder that still holds a project's own test keeps it).
 */
export function dropFlowkitCopy(projectDir, dryRun = false) {
  const removed = ["flows/lib/flowkit", "flows/templates"].filter((dir) => fs.existsSync(path.join(projectDir, dir)));
  const tests = path.join(projectDir, "flows", "tests");
  for (const item of removed) {
    console.log(`  remove       ${item} (flowkit is the power-flowkit package)`);
    if (!dryRun) fs.rmSync(path.join(projectDir, item), { recursive: true, force: true });
  }
  if (!dryRun && fs.existsSync(tests))
    for (const entry of fs.readdirSync(tests, { withFileTypes: true }))
      if (entry.isDirectory() && emptyFolder(path.join(tests, entry.name)))
        fs.rmSync(path.join(tests, entry.name), { recursive: true, force: true });
  return removed;
}

/**
 * Removes the starter's own way of using flowkit from source (kit 2.4.0, before flowkit had its own repository) from
 * a pyproject.toml text: the uv workspace on packages/flowkit and the `power-flowkit = { workspace = true }` source.
 */
export function dropFlowkitSource(text) {
  return text
    .replace(/(^#[^\n]*\n)*^\[tool\.uv\.workspace\]\s*\nmembers\s*=\s*\[\s*"packages\/flowkit"\s*\]\s*\n\n?/m, "")
    .replace(/^\[tool\.uv\.sources\]\s*\npower[-_.]flowkit\s*=\s*\{[^}\n]*\}\s*\n\n?(?=\[|(?![\s\S]))/m, "")
    .replace(/^power[-_.]flowkit\s*=\s*\{[^}\n]*workspace[^}\n]*\}\s*\n/m, "");
}

/** The flowkit step of `kit:update`. Returns the pyproject.toml changes (empty when it stays as it is). */
export function updateFlowkit(projectDir, sourceDir, sourceKit, dryRun = false) {
  if (path.resolve(projectDir) === path.resolve(sourceDir)) return [];
  const pins = Object.values(pythonPins(sourceDir, sourceKit.pyproject?.dependencies));
  if (pins.length) dropFlowkitCopy(projectDir, dryRun);
  rewriteFlowkitImports(projectDir, dryRun);
  const file = path.join(projectDir, "pyproject.toml");
  if (!pins.length || !fs.existsSync(file)) return [];
  const text = fs.readFileSync(file, "utf8");
  const next = pins.reduce(setDependency, dropFlowkitSource(text));
  if (next === text) return [];
  for (const pin of pins) console.log(`  pyproject    dependencies ${pin}`);
  if (!dryRun) fs.writeFileSync(file, next);
  return pins;
}

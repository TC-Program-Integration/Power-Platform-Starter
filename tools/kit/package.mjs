/**
 * The package.json part of a kit update: the scripts and packages the kit's tools need
 * (kit.json "packageJson" lists their names) are copied from the starter's package.json.
 * Nothing else in package.json is touched, and nothing is removed. A project keeps an entry
 * it changed on purpose by listing it under "packageJsonKeep" in its own kit.json.
 */
import fs from "node:fs";
import path from "node:path";

/** The kit packages' folders in a starter of kit 2.2 to 2.4, before they moved to their own repository. */
const kitPackageFolders = ["power-kit", "flowkit"];

/**
 * A project made as a copy of the starter (kit 2.2 to 2.4) also copied the source of the kit packages (packages/
 * power-kit and flowkit). A project takes them from npm and PyPI only, so the update removes that copy; it never
 * touches the starter itself (`projectDir` and `sourceDir` the same folder). It also removes the starter's tests
 * of those packages (dropPackageTests). Returns what it removed.
 */
export function dropPackageSources(projectDir, sourceDir, dryRun = false) {
  if (path.resolve(projectDir) === path.resolve(sourceDir)) return [];
  const packagesDir = path.join(projectDir, "packages");
  const sourcePackages = path.join(sourceDir, "packages");
  const names = new Set([
    ...kitPackageFolders,
    ...(fs.existsSync(sourcePackages) ? fs.readdirSync(sourcePackages) : []),
  ]);
  const removed = fs.existsSync(packagesDir)
    ? fs
        .readdirSync(packagesDir)
        .filter((name) => names.has(name))
        .map((name) => `packages/${name}`)
    : [];
  for (const folder of removed) {
    console.log(`  remove       ${folder}/ (a project takes it from npm or PyPI)`);
    if (!dryRun) fs.rmSync(path.join(projectDir, folder), { recursive: true, force: true });
  }
  if (!dryRun && fs.existsSync(packagesDir) && fs.readdirSync(packagesDir).length === 0)
    fs.rmSync(packagesDir, { recursive: true });
  return [...removed, ...dropPackageTests(projectDir, sourceDir, dryRun)];
}

/** The starter's own tests of its npm packages, which a copy of the starter brought along. */
const packageTestDirs = ["test/unit/core", "test/unit/ui", "test/unit/schema-dsl"];

/** Every file under `dir`, relative to `root` with forward slashes. */
const filesUnder = (root, dir) =>
  fs.existsSync(path.join(root, dir))
    ? fs
        .readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    : [];

/**
 * Removes the starter's tests of the power-kit from a project that copied them: they test the package, which
 * the starter tests before each release. Only a file the starter has at the same path goes (in any version: the
 * starter may have changed it since), never a kit file (`kit.json` include); a test of the project's own stays.
 */
function dropPackageTests(projectDir, sourceDir, dryRun) {
  const kitFile = path.join(sourceDir, "kit.json");
  const { include = [] } = fs.existsSync(kitFile) ? JSON.parse(fs.readFileSync(kitFile, "utf8")) : {};
  const removed = packageTestDirs
    .flatMap((dir) => filesUnder(projectDir, dir))
    .filter((file) => !include.includes(file))
    .filter((file) => fs.existsSync(path.join(sourceDir, file)));
  for (const file of removed) {
    console.log(`  remove       ${file} (tests the npm package)`);
    if (!dryRun) fs.rmSync(path.join(projectDir, file));
  }
  return removed;
}

/**
 * The range a project installs for a package of the starter's workspace ("workspace:*", in the
 * starter's package.json): the caret range of that package's version, as published on npm. Any
 * other value is returned as it is.
 */
export function publishedRange(sourceDir, name, value) {
  if (typeof value !== "string" || !value.startsWith("workspace:")) return value;
  const packagesDir = path.join(sourceDir, "packages");
  const folders = fs.existsSync(packagesDir) ? fs.readdirSync(packagesDir) : [];
  for (const folder of folders) {
    const file = path.join(packagesDir, folder, "package.json");
    if (!fs.existsSync(file)) continue;
    const workspacePackage = JSON.parse(fs.readFileSync(file, "utf8"));
    if (workspacePackage.name === name) return `^${workspacePackage.version}`;
  }
  throw new Error(`${name} is "${value}" in the starter, but packages/ has no package of that name.`);
}

/**
 * Copies the listed entries from the source package.json into the project's. Returns one line
 * per change ("scripts.release added", "devDependencies.vitest ^4 -> ^5"); writes nothing on a dry run.
 * An entry named in `keep` ("scripts.check") is left as the project has it; each one the kit would
 * have changed is added to `kept`, so the update can say so.
 */
export function mergePackageJson(projectDir, sourceDir, lists, dryRun = false, keep = [], kept = []) {
  const file = path.join(projectDir, "package.json");
  const project = JSON.parse(fs.readFileSync(file, "utf8"));
  const source = JSON.parse(fs.readFileSync(path.join(sourceDir, "package.json"), "utf8"));
  const changes = [];
  for (const [section, names] of Object.entries(lists)) {
    for (const name of names) {
      const value = publishedRange(sourceDir, name, source[section]?.[name]);
      const current = project[section]?.[name];
      if (value === undefined || value === current) continue;
      if (keep.includes(`${section}.${name}`)) {
        kept.push(`${section}.${name}`);
        continue;
      }
      project[section] = { ...project[section], [name]: value };
      changes.push(current === undefined ? `${section}.${name} added` : `${section}.${name} ${current} -> ${value}`);
    }
  }
  if (changes.length && !dryRun) fs.writeFileSync(file, `${JSON.stringify(project, null, 2)}\n`);
  return changes;
}

/**
 * The package.json step of `kit:update`: merges what the kit lists, honouring the project's "packageJsonKeep", and
 * prints one line per change and per kept entry. Returns the changes (an empty list when package.json stays as it is).
 */
export function updatePackageJson(projectDir, sourceDir, sourceKit, projectKit, dryRun) {
  const kept = [];
  const changes = mergePackageJson(
    projectDir,
    sourceDir,
    sourceKit.packageJson ?? {},
    dryRun,
    projectKit?.packageJsonKeep ?? [],
    kept,
  );
  for (const line of changes) console.log(`  package.json ${line}`);
  for (const entry of kept) console.log(`  package.json ${entry} kept (packageJsonKeep)`);
  return changes;
}

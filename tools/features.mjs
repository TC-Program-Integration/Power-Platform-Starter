/**
 * Reads webresources.config.mjs and describes each feature's web resources. Shared by the
 * build, the preview and the scaffold.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const projectDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const configFile = path.join(projectDir, "webresources.config.mjs");

/** "quick-task" → "QuickTask" */
export const pascalCase = (name) => name.replace(/(^|-)([a-z0-9])/g, (_m, _d, c) => c.toUpperCase());

/** The web-resource name segment for a feature: dashes become underscores ("a-b" becomes "a_b"). */
export const resourceSegment = (name) => name.replace(/-/g, "_");

export async function loadConfig() {
  // Cache-busting query so a changed config is re-read in watch mode
  const { default: config } = await import(`${pathToFileURL(configFile).href}?t=${Date.now()}`);
  if (!/^[a-z][a-z0-9]{1,7}$/.test(config.prefix)) {
    throw new Error(`webresources.config.mjs: prefix "${config.prefix}" must be a publisher prefix like "new".`);
  }
  return config;
}

/** The npm package that holds the shared web kit (core, UI kit, schema builders). */
export const kitPackage = "@tc-program-integration/power-kit";

/** The folder of the kit package as installed for the project in `dir` (found the way Node finds a package). */
export function kitPackageDir(dir) {
  try {
    return path.dirname(createRequire(path.join(dir, "package.json")).resolve(`${kitPackage}/package.json`));
  } catch {
    throw new Error(`${kitPackage} is not installed: run pnpm install.`);
  }
}

/**
 * The short import names for the shared code of a project: "@core", "@ui", "@schema-dsl" (the
 * kit package's folders) and "@schema" (the project's own tables). Keep in step with "paths" in
 * tsconfig.json and the vitest configs.
 */
export const aliasesFor = (dir) => {
  const kit = kitPackageDir(dir);
  return {
    "@core": path.join(kit, "core"),
    "@ui": path.join(kit, "ui"),
    "@schema-dsl": path.join(kit, "schema-dsl"),
    "@schema": path.join(dir, "schema"),
  };
};

/**
 * esbuild options shared by the build and the preview. React and the page are bundled into one
 * script (a web resource is a single flat file, so there is no code splitting); JSX is compiled
 * with the automatic runtime. The CSS the components import comes out as a separate css output,
 * which writeBundles() puts in front of the feature's own page.css. esbuild itself writes
 * nothing (write: false); writeBundles() does.
 */
export const bundleOptions = (config) => ({
  bundle: true,
  format: "iife",
  target: "es2020",
  logLevel: "warning",
  jsx: "automatic",
  // Short import names: "@core" and "@ui" are the kit package's folders (also set in tsconfig.json and vitest.config.mts)
  alias: aliasesFor(projectDir),
  write: false,
  define: {
    WEB_RESOURCE_PREFIX: JSON.stringify(config.prefix),
    // React's production build: smaller and faster, without the development warnings
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
});

/** The feature's own styles (page/page.css), "" when it has none. */
export function ownCss(feature) {
  const file = path.join(feature.pageDir, "page.css");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}

/** The published page.css: the CSS of the components the page uses first, then the feature's own, which can override it. */
export const joinCss = (componentCss, feature) => [componentCss, ownCss(feature)].filter(Boolean).join("\n");

/**
 * Writes what esbuild produced (it ran with write: false) to disk and returns the CSS outputs
 * by file path. JavaScript and source maps are written as they are.
 */
export function writeBundles(result) {
  const css = new Map();
  for (const file of result.outputFiles) {
    if (file.path.endsWith(".css")) {
      css.set(file.path, file.text);
      continue;
    }
    fs.mkdirSync(path.dirname(file.path), { recursive: true });
    fs.writeFileSync(file.path, file.contents);
  }
  return css;
}

/** The image types a feature's images/ folder may hold; each is copied as it is (a command button icon, a logo). */
export const imageExtensions = [".svg", ".png", ".gif", ".jpg", ".jpeg", ".ico"];

/** The images in a feature's images/ folder (`dir` is the feature's folder), by file name; none when it is missing. */
export function imagesOf(dir) {
  const imagesDir = path.join(dir, "images");
  if (!fs.existsSync(imagesDir)) return [];
  return fs
    .readdirSync(imagesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && imageExtensions.includes(path.extname(entry.name).toLowerCase()))
    .map((entry) => ({ from: path.join(imagesDir, entry.name), file: entry.name }))
    .sort((a, b) => a.file.localeCompare(b.file));
}

/** The files of one feature and the web resource name each becomes. */
export function featureFiles(config, name) {
  const dir = path.join(projectDir, "src", "features", name);
  if (!fs.existsSync(dir))
    throw new Error(`Feature "${name}" is listed in webresources.config.mjs but src/features/${name}/ does not exist.`);
  const pageDir = path.join(dir, "page");
  const has = (file) => fs.existsSync(path.join(dir, file));
  const resource = (file) => `${config.prefix}_${resourceSegment(name)}_${file}`;
  return {
    name,
    dir,
    pageDir,
    globalName: pascalCase(name),
    command: has("command/index.ts")
      ? { entry: path.join(dir, "command", "index.ts"), out: "command.js", resource: resource("command.js") }
      : null,
    script: has("page/index.tsx")
      ? { entry: path.join(pageDir, "index.tsx"), out: "page.js", resource: resource("page.js") }
      : null,
    copies: ["page.html"]
      .filter((file) => has(`page/${file}`))
      .map((file) => ({ from: path.join(pageDir, file), out: file, resource: resource(file) })),
    css: has("page/page.html") ? { out: "page.css", resource: resource("page.css") } : null,
    // images/icon.svg → <prefix>_<name>_icon.svg, copied byte for byte
    images: imagesOf(dir).map(({ from, file }) => ({ from, out: file, resource: resource(file) })),
  };
}

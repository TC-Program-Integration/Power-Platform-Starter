#!/usr/bin/env node
/**
 * Builds every feature listed in webresources.config.mjs into dist/ as flat web-resource files,
 * and prints the web resources to upload.
 *
 *   pnpm build            dist/<prefix>_<feature>_{command.js,page.js,page.html,page.css}
 *                         (page.css = the CSS of the components the page uses + the feature's page/page.css),
 *                         and each image of the feature's images/ folder as dist/<prefix>_<feature>_<file>
 *   pnpm build --watch    rebuilds on save
 *   pnpm build --minify   smaller scripts (React is about 0.6 MB unminified); readable stack traces are lost
 *
 * page.html's references to its page.js/page.css are rewritten to those files' full resource names,
 * so they resolve once deployed. It ends by writing webresources.links.xml and dist/deploy.json
 * (see build/manifest.mjs), and dist/schema.json when the project has a schema/ folder (see schema/build.mjs).
 */
import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { writeManifest } from "./build/manifest.mjs";
import { bundleOptions, featureFiles, joinCss, loadConfig, projectDir, writeBundles } from "./features.mjs";
import { buildSchema, printProblems } from "./schema/build.mjs";

const watch = process.argv.includes("--watch");
const minify = process.argv.includes("--minify");
const config = await loadConfig();
const outRoot = path.join(projectDir, "dist");
fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(outRoot, { recursive: true });

const common = { ...bundleOptions(config), minify };

/** Rewrites page.html's sibling references (page.js, page.css) to their full flat resource names. */
function rewriteHtml(html, feature) {
  let out = html;
  if (feature.script) out = out.replaceAll('"page.js"', `"${feature.script.resource}"`);
  if (feature.css) out = out.replaceAll('"page.css"', `"${feature.css.resource}"`);
  return out;
}

const listing = [];
const entryPoints = [];
for (const name of config.features) {
  const feature = featureFiles(config, name);

  // page.css = the CSS of the components the page uses, then the feature's own page/page.css
  const cssFile = feature.css ? path.join(outRoot, feature.css.resource) : null;
  let componentCss = "";
  const writeCss = () => cssFile && fs.writeFileSync(cssFile, joinCss(componentCss, feature));
  const collect = {
    name: "collect",
    setup(build) {
      build.onEnd((result) => {
        if (result.errors.length) return;
        const css = writeBundles(result);
        componentCss = (cssFile && css.get(cssFile)) ?? "";
        writeCss();
      });
    },
  };

  const builds = [];
  if (feature.command)
    builds.push({
      ...common,
      entryPoints: [feature.command.entry],
      outfile: path.join(outRoot, feature.command.resource),
      globalName: feature.globalName,
      plugins: [
        { name: "write", setup: (build) => build.onEnd((result) => result.errors.length || writeBundles(result)) },
      ],
    });
  if (feature.script)
    builds.push({
      ...common,
      entryPoints: [feature.script.entry],
      outfile: path.join(outRoot, feature.script.resource),
      plugins: [collect],
    });
  for (const options of builds) {
    if (watch) await (await esbuild.context(options)).watch();
    else await esbuild.build(options);
  }
  for (const copy of feature.copies) {
    const dest = path.join(outRoot, copy.resource);
    const write = () => fs.writeFileSync(dest, rewriteHtml(fs.readFileSync(copy.from, "utf8"), feature));
    write();
    if (watch) fs.watchFile(copy.from, { interval: 500 }, write);
  }
  for (const image of feature.images) {
    const copy = () => fs.copyFileSync(image.from, path.join(outRoot, image.resource));
    copy();
    if (watch) fs.watchFile(image.from, { interval: 500 }, copy);
  }
  writeCss();
  if (watch && feature.css) fs.watchFile(path.join(feature.pageDir, "page.css"), { interval: 500 }, writeCss);
  for (const item of [feature.command, feature.script, ...feature.copies, feature.css, ...feature.images].filter(
    Boolean,
  ))
    listing.push(item.resource);
  if (feature.command) entryPoints.push(...commandEntryPoints(feature, path.join(outRoot, feature.command.resource)));
}

/** The functions command.js exports, as "<Global>.<function>": what goes into the command designer's Function box. */
function commandEntryPoints(feature, file) {
  const sandbox = { console };
  vm.createContext(sandbox);
  try {
    vm.runInContext(fs.readFileSync(file, "utf8"), sandbox);
  } catch {
    return []; // not built yet (watch mode) or it needs the browser to load: skip the listing
  }
  const exported = sandbox[feature.globalName] ?? {};
  return Object.keys(exported)
    .filter((key) => typeof exported[key] === "function")
    .map((key) => ({ library: feature.command.resource, entry: `${feature.globalName}.${key}` }));
}

console.log(`Built ${config.features.length} feature(s) into dist/. Web resources:`);
for (const line of listing) console.log(`  ${line}`);
if (entryPoints.length) {
  console.log("\nCommand entry points (command designer: Library and Function):");
  for (const { library, entry } of entryPoints) console.log(`  Library  ${library}\n  Function ${entry}\n`);
}
const problems = writeManifest(projectDir, config, listing, entryPoints);
console.log("Wrote webresources.links.xml (Web Resources Manager) and dist/deploy.json (buttons, dv:verify).");
for (const problem of problems) console.warn(`  webresources.config.mjs ${problem}`);

// dist/ was just cleared, so the schema is written again (pnpm build has already type-checked it)
const schema = await buildSchema(projectDir);
if (!schema.skipped) {
  printProblems(schema.problems);
  if (!schema.written) {
    console.error("schema/ has errors: dist/schema.json was not written.");
    process.exitCode = 1;
  } else console.log("Wrote dist/schema.json (Schema as Code).");
}
if (watch) console.log("Watching for changes...");

#!/usr/bin/env node
/**
 * Creates a feature from tools/templates/feature: a command, a dialog page that creates a
 * record, its rules, its schema expectations, and unit and browser tests. The result builds, previews
 * and passes its tests straight away; then adapt config.ts and the page.
 *
 *   pnpm new:feature site-visit "Site visit"
 */
import fs from "node:fs";
import path from "node:path";
import { configFile, pascalCase, projectDir } from "./features.mjs";

const [name, title, titleFr] = process.argv.slice(2).filter((arg) => arg !== "--");
if (!name || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) {
  console.error(
    'Usage: pnpm new:feature <kebab-case-name> ["Title"] ["Titre"]   e.g. pnpm new:feature site-visit "Site visit" "Visite sur place"',
  );
  process.exit(1);
}
const featureDir = path.join(projectDir, "src", "features", name);
if (fs.existsSync(featureDir)) {
  console.error(`src/features/${name}/ already exists.`);
  process.exit(1);
}

const templateDir = path.join(projectDir, "tools", "templates", "feature");
const words = name.split("-");
const englishTitle = title || [words[0][0].toUpperCase() + words[0].slice(1), ...words.slice(1)].join(" ");
const replacements = {
  // __resource__ is the web-resource name segment: dashes become underscores, since a web
  // resource is a flat file named "<prefix>_<resource>_<file>". Keep this before __name__.
  __resource__: words.join("_"),
  __name__: name,
  __Name__: pascalCase(name),
  __TitleFr__: titleFr || englishTitle,
  __Title__: englishTitle,
};
const fill = (text) => Object.entries(replacements).reduce((out, [key, value]) => out.replaceAll(key, value), text);

const written = [];
const write = (target, source) => {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, fill(fs.readFileSync(source, "utf8")));
  written.push(path.relative(projectDir, target));
};

// Everything in the template except tests/ (those go to test/) keeps its folder
const copyTree = (relative) => {
  for (const entry of fs.readdirSync(path.join(templateDir, relative), { withFileTypes: true })) {
    const next = path.join(relative, entry.name);
    if (entry.isDirectory() && next !== "tests") copyTree(next);
    else if (entry.isFile()) write(path.join(featureDir, fill(next)), path.join(templateDir, next));
  }
};
copyTree("");
write(path.join(projectDir, "test", "unit", `${name}.test.tsx`), path.join(templateDir, "tests", "unit.test.tsx"));
write(path.join(projectDir, "test", "e2e", `${name}.spec.ts`), path.join(templateDir, "tests", "e2e.spec.ts"));

// Add the feature to webresources.config.mjs
const config = fs.readFileSync(configFile, "utf8");
const updated = config.replace(/features:\s*\[([^\]]*)\]/, (_m, list) => {
  const items = list
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!items.includes(JSON.stringify(name))) items.push(JSON.stringify(name));
  return `features: [${items.join(", ")}]`;
});
if (/features:\s*\[/.test(config) && updated === config) {
  // Already listed.
} else if (updated === config) {
  console.warn(`Add "${name}" to the features list in webresources.config.mjs yourself.`);
} else {
  fs.writeFileSync(configFile, updated);
  written.push("webresources.config.mjs (features list)");
}

console.log(`Created feature "${name}":`);
for (const file of written) console.log(`  ${file}`);
console.log(`
Next:
  pnpm dv:preview ${name}     try it on mock data
  pnpm test                   its unit tests
  Then change config.ts (table and columns), the page and the tests. See https://tc-program-integration.github.io/docs/internal/guide/4-build/build-a-feature/.`);

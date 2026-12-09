/**
 * Hand-offs written at the end of `pnpm build`, so nothing is typed by hand when deploying:
 *
 *   webresources.links.xml  the Web Resources Manager (XrmToolBox) links every built file to its
 *                           web resource and runs `pnpm build` before each push
 *   dist/deploy.json        every web resource and command button, for `pnpm dv:verify` and the
 *                           Command Buttons tool (XrmToolBox), which creates the buttons
 */
import fs from "node:fs";
import path from "node:path";
import { resourceSegment } from "../features.mjs";

export const linksFileName = "webresources.links.xml";
const typeOf = {
  ".js": "js",
  ".html": "html",
  ".css": "css",
  ".svg": "svg",
  ".png": "png",
  ".gif": "gif",
  ".jpg": "jpg",
  ".jpeg": "jpg",
  ".ico": "ico",
};
const escapeXml = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The web resources of the built features: name, file relative to the project, type. */
export function webResources(listing) {
  return listing.map((name) => ({ name, file: `dist/${name}`, type: typeOf[path.extname(name)] }));
}

/** The optional fields of a button (labelFr, icon, tooltip, tooltipFr, sequence) that are set in the config. */
function optional(button) {
  const fields = {};
  for (const key of ["labelFr", "icon", "tooltip", "tooltipFr", "sequence"])
    if (button[key] !== undefined) fields[key] = button[key];
  return fields;
}

/**
 * The command buttons asked for in webresources.config.mjs (`buttons`: one button, or a list of
 * them when the same command goes on several tables), checked against the functions command.js
 * really exports. Returns { commands, problems }.
 */
export function commandButtons(config, entryPoints) {
  const commands = [];
  const problems = [];
  for (const [feature, spec] of Object.entries(config.buttons ?? {})) {
    const library = `${config.prefix}_${resourceSegment(feature)}_command.js`;
    for (const button of Array.isArray(spec) ? spec : [spec]) {
      const fn = button.function ?? "open";
      const entry = entryPoints.find((point) => point.library === library && point.entry.endsWith(`.${fn}`));
      if (!config.features.includes(feature)) problems.push(`buttons.${feature}: "${feature}" is not in features`);
      else if (!entry) problems.push(`buttons.${feature}: command.js does not export a function "${fn}"`);
      if (!button.label || !button.table) problems.push(`buttons.${feature}: label and table are required`);
      if (!entry || !button.label || !button.table) continue;
      const id = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
      commands.push({
        feature,
        uniqueName: `${config.prefix}_${id(feature)}_${id(fn)}_${id(button.table)}`,
        label: button.label,
        table: button.table,
        location: button.location ?? "form",
        library,
        function: entry.entry,
        parameters: ["PrimaryControl"],
        ...optional(button),
      });
    }
  }
  return { commands, problems };
}

/** A link's path in one spelling (forward slashes, lower case), to compare it with the built files. */
const samePath = (file) => file.replaceAll("\\", "/").toLowerCase();

/**
 * Links kept from an existing links file: those made by hand in the tool, including a name of your own for
 * a built file. A link into dist/ to a file this build no longer writes (a removed feature, an old prefix)
 * is stale and goes.
 */
function keptLinks(existing, builtNames, builtFiles) {
  const links = [...existing.matchAll(/<Link\s+Name="([^"]*)"\s+Path="([^"]*)"\s*\/>/g)];
  const stale = (file) => samePath(file).startsWith("dist/") && !builtFiles.has(samePath(file));
  return links
    .map(([, name, file]) => ({ name, file }))
    .filter(({ name, file }) => !builtNames.has(name.toLowerCase()) && !stale(file));
}

/** The links file for the Web Resources Manager, keeping links and folders the team added in the tool. */
export function linksXml(resources, existing = "") {
  const builtNames = new Set(resources.map((resource) => resource.name.toLowerCase()));
  const links = [
    ...keptLinks(existing, builtNames, new Set(resources.map((resource) => samePath(resource.file)))),
    ...resources.map((resource) => ({ name: resource.name, file: resource.file })),
  ].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  const folders = existing.match(/<Folders>[\s\S]*?<\/Folders>|<Folders\s*\/>/)?.[0] ?? "<Folders />";
  return [
    '<?xml version="1.0"?>',
    "<WebResourcesManagerLinks>",
    "  <BuildCommand>pnpm build</BuildCommand>",
    `  ${folders}`,
    "  <Links>",
    ...links.map((link) => `    <Link Name="${escapeXml(link.name)}" Path="${escapeXml(link.file)}" />`),
    "  </Links>",
    "</WebResourcesManagerLinks>",
    "",
  ].join("\n");
}

/** Writes both hand-offs; returns the button problems to print. */
export function writeManifest(projectDir, config, listing, entryPoints) {
  const resources = webResources(listing);
  const { commands, problems } = commandButtons(config, entryPoints);
  const linksFile = path.join(projectDir, linksFileName);
  const existing = fs.existsSync(linksFile) ? fs.readFileSync(linksFile, "utf8") : "";
  const xml = linksXml(resources, existing);
  if (xml !== existing) fs.writeFileSync(linksFile, xml);
  const deploy = { prefix: config.prefix, webResources: resources, commands };
  fs.writeFileSync(path.join(projectDir, "dist", "deploy.json"), `${JSON.stringify(deploy, null, 2)}\n`);
  return problems;
}

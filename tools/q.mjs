#!/usr/bin/env node
/**
 * Runs a FetchXML query against Dataverse through the Power Platform CLI (pac), using the
 * pac auth profile you are signed in with. This tool never handles your credentials.
 *
 *   pnpm dv:q tools/queries/my-user.xml
 *   pnpm dv:q "<fetch count='5'><entity name='account'><attribute name='name'/></entity></fetch>"
 *   pnpm dv:q tools/queries/my-user.xml --env https://<org>.crm3.dynamics.com
 *
 * pac pages every query itself, so a `top` attribute is changed to `count` before running.
 * The output is also saved to tools/.out/last-query.txt.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pacFetch } from "./pac.mjs";

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
// "pnpm dv:q -- x" passes the "--" through; ignore it.
const args = process.argv.slice(2).filter((arg) => arg !== "--");
const envIndex = args.indexOf("--env");
const environment = envIndex === -1 ? undefined : args.splice(envIndex, 2)[1];
const input = args.join(" ").trim();

if (!input) {
  console.error('Usage: pnpm dv:q <file.xml | "<fetch>…</fetch>"> [--env <org url>]');
  process.exit(1);
}

const isFile = fs.existsSync(input) && fs.statSync(input).isFile();
const text = isFile ? fs.readFileSync(input, "utf8") : input;
if (
  !text
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim()
    .startsWith("<fetch")
) {
  console.error("The query must be FetchXML starting with <fetch>.");
  process.exit(1);
}
if (/<fetch\b[^>]*\btop=/.test(text)) {
  console.error("Note: changed top= to count= (pac adds its own paging).");
}

let result;
try {
  result = await pacFetch(text, { environment });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
console.log(result.output);

const outDir = path.join(toolsDir, ".out");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "last-query.txt"), `${result.fetchXml}\n\n${result.output}\n`);
process.exit(result.ok ? 0 : 1);

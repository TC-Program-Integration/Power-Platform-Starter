#!/usr/bin/env node
/**
 * Reads a table's real names from Dataverse (read-only, through pac), so they are not typed by
 * hand: its entity set, the options of its choice columns and, if you ask, a few sample rows.
 *
 *   pnpm dv:pull <table> --columns a,b,c              prints a config.ts snippet and the choices
 *   pnpm dv:pull <table> --columns a,b --records 3    also takes 3 rows (check them for personal data!)
 *   pnpm dv:pull <table> --columns a,b --into tools/preview/mock-data.json
 *                                                    adds the table and its choices to that mock data
 *   --name-field <column>, --id-field <column>       the name and id columns (id default <table>id;
 *                                                    activities such as task use activityid)
 *   --env <org url>                                  another environment than pac's current one
 *
 * The result is also saved to tools/.out/pull-<table>.json.
 */
import fs from "node:fs";
import path from "node:path";
import { projectDir } from "./features.mjs";
import { pacFetch } from "./pac.mjs";
import { configSnippet, mockChoices, mockTable, parseTable } from "./pull/parse.mjs";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const option = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const table = args[0];
const columns = (option("--columns") ?? "").split(",").filter(Boolean);
const records = Number(option("--records") ?? 0);
const environment = option("--env");
if (!table || table.startsWith("--") || !columns.length) {
  console.error("Usage: pnpm dv:pull <table> --columns a,b,c [--records n] [--into mock-data.json] [--env url]");
  process.exit(1);
}

async function fetchRows(xml, what) {
  const result = await pacFetch(xml, { environment });
  if (!result.ok) {
    console.error(`Could not read ${what}:\n${result.output}`);
    process.exit(1);
  }
  return parseTable(result.output);
}

const attrs = (list) => list.map((name) => `<attribute name="${name}" />`).join("");
const [entityRow] = await fetchRows(
  `<fetch count="1"><entity name="entity">${attrs(["name", "entitysetname", "objecttypecode"])}
     <filter><condition attribute="name" operator="eq" value="${table}" /></filter></entity></fetch>`,
  `table ${table}`,
);
if (!entityRow) {
  console.error(`No table named "${table}" in this environment (use the logical name, in lower case).`);
  process.exit(1);
}
const optionRows = await fetchRows(
  `<fetch><entity name="stringmap">${attrs(["attributename", "attributevalue", "langid", "value"])}<filter>
     <condition attribute="objecttypecode" operator="eq" value="${entityRow.objecttypecode}" />
     <condition attribute="attributename" operator="in">${columns.map((c) => `<value>${c}</value>`).join("")}</condition>
   </filter></entity></fetch>`,
  "choice options",
);
const idField = option("--id-field") ?? `${table}id`;
const rows = records
  ? await fetchRows(
      `<fetch count="${records}"><entity name="${table}">${attrs([idField, ...columns])}</entity></fetch>`,
      "rows",
    )
  : [];

const result = {
  table: mockTable(entityRow, rows, { idField, nameField: option("--name-field") }),
  choices: mockChoices(table, optionRows),
};
console.log(
  `config.ts (${table}, entity set ${entityRow.entitysetname}):\n\n${configSnippet(table, entityRow.entitysetname, columns)}\n`,
);
console.log(`Choices: ${Object.keys(result.choices).join(", ") || "none among these columns"}`);

const out = path.join(projectDir, "tools", ".out", `pull-${table}.json`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(`Saved tools/.out/pull-${table}.json`);

const into = option("--into");
if (into) {
  const file = path.resolve(into);
  const mock = JSON.parse(fs.readFileSync(file, "utf8"));
  mock.tables = { ...mock.tables, [table]: { ...mock.tables?.[table], ...result.table } };
  mock.choices = { ...mock.choices, ...result.choices };
  fs.writeFileSync(file, `${JSON.stringify(mock, null, 2)}\n`);
  console.log(
    `Added ${table} and its choices to ${path.relative(projectDir, file)}${rows.length ? "; check the rows for personal data before you commit" : ""}.`,
  );
}

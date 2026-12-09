/**
 * Checks that the environment still has every table, column, choice, record and N:N
 * relationship the features rely on (each feature's schema.ts). Runs real queries through
 * pac (pnpm test:dataverse); needs `pac auth create` first. Read-only.
 *
 * A failure means Dataverse changed and the code (config.ts, schema.ts) needs updating, or
 * the other way round. All queries start together in beforeAll (pac runs PAC_CONCURRENCY
 * at a time, default 6); the tests then only check the answers.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { choiceLabels, choices, choiceValues, records, relationships, tables } from "./expectations";
import {
  choiceOptionsOf,
  columnsQuery,
  fetchXml,
  intersectRows,
  type PacResult,
  recordsNamedLike,
  rowsOf,
  whoAmI,
} from "./queries";

const answers = {
  tables: new Map<string, Promise<PacResult>>(),
  choices: new Map<string, Promise<PacResult & { note?: string }>>(),
  records: new Map<string, Promise<PacResult>>(),
  relationships: new Map<string, Promise<PacResult>>(),
};
const tableKey = (t: { table: string; columns: string[] }) => `${t.table}|${t.columns.join(",")}`;

beforeAll(async () => {
  const who = whoAmI();
  for (const t of tables) answers.tables.set(tableKey(t), fetchXml(columnsQuery(t.table, t.columns)));

  const choiceColumns = new Map<string, Set<string>>();
  for (const { table, column } of choices)
    choiceColumns.set(table, (choiceColumns.get(table) ?? new Set()).add(column));
  for (const [table, columns] of choiceColumns) answers.choices.set(table, choiceOptionsOf(table, [...columns]));

  for (const r of records)
    answers.records.set(`${r.table}|${r.contains}`, recordsNamedLike(r.table, r.nameColumn, r.contains));
  for (const r of relationships) answers.relationships.set(r.schemaName, intersectRows(r.schemaName));

  const signedIn = await who;
  if (!signedIn.ok) {
    throw new Error(
      `pac is not signed in, so Dataverse cannot be checked. Run "pac auth create --environment <org url>" first.\n${signedIn.output}`,
    );
  }
  console.log(
    `Checking Dataverse environment: ${/Connected to\.\.\.\s*(.+)/.exec(signedIn.output)?.[1] ?? "(see pac org who)"}`,
  );
  await Promise.allSettled([
    ...answers.tables.values(),
    ...answers.choices.values(),
    ...answers.records.values(),
    ...answers.relationships.values(),
  ]);
}, 600_000);

describe.skipIf(tables.length === 0)("tables and columns", () => {
  it.each(tables)("$table has the columns used by $usedBy", async (t) => {
    const all = await answers.tables.get(tableKey(t))!;
    if (all.ok) return;
    // Find every missing column, not just the first one pac reports.
    const [tableItself, ...perColumn] = await Promise.all([
      fetchXml(columnsQuery(t.table, [])),
      ...t.columns.map((column) => fetchXml(columnsQuery(t.table, [column]))),
    ]);
    expect(tableItself.ok, `Table ${t.table} could not be read:\n${tableItself.output}`).toBe(true);
    expect(
      t.columns.filter((_, i) => !perColumn[i].ok),
      `Missing in ${t.table}:\n${all.output}`,
    ).toEqual([]);
    expect(all.ok, all.output).toBe(true);
  });
});

describe.skipIf(choices.length === 0)("choice columns", () => {
  it.each(choices)("$column on $table has options ($usedBy)", async ({ table, column }) => {
    const options = await answers.choices.get(table)!;
    expect(options.ok, options.output).toBe(true);
    if (options.note) console.warn(options.note);
    expect(rowsOf(options.output, column).length, `No options found for ${table}.${column}`).toBeGreaterThan(0);
  });
});

describe.skipIf(choiceValues.length === 0)("choice values written in the code", () => {
  it.each(choiceValues)("$column on $table has the values used by $usedBy", async ({ table, column, values }) => {
    const rows = rowsOf((await answers.choices.get(table)!).output, column);
    const missing = values!
      .map(String)
      .filter((value) => !rows.some((line) => new RegExp(`(^|\\s)${value}(\\s|$)`).test(line)));
    expect(missing, `${column} options in Dataverse:\n${rows.join("\n") || "(none)"}`).toEqual([]);
  });
});

describe.skipIf(choiceLabels.length === 0)("choice labels compared in the code", () => {
  it.each(choiceLabels)('$column on $table has the label "$label" ($usedBy)', async ({ table, column, label }) => {
    const rows = rowsOf((await answers.choices.get(table)!).output, column);
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    expect(
      rows.some((line) => new RegExp(`(^|\\s)${escaped}(\\s|$)`).test(line.replace(column, ""))),
      `No ${column} option labelled "${label}":\n${rows.join("\n") || "(none)"}`,
    ).toBe(true);
  });
});

describe.skipIf(records.length === 0)("records looked up by name", () => {
  it.each(records)('$table has a record named like "$contains" ($usedBy)', async ({ table, contains }) => {
    const result = await answers.records.get(`${table}|${contains}`)!;
    expect(result.ok, result.output).toBe(true);
    expect(result.output.toLowerCase(), `No ${table} record named like "${contains}"`).toContain(
      contains.toLowerCase(),
    );
  });
});

describe.skipIf(relationships.length === 0)("N:N relationships", () => {
  it.each(relationships)("$schemaName exists ($usedBy)", async ({ schemaName }) => {
    const result = await answers.relationships.get(schemaName)!;
    expect(
      result.ok,
      `Relationship ${schemaName} (intersect table ${schemaName.toLowerCase()}) not found:\n${result.output}`,
    ).toBe(true);
  });
});

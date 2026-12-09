/**
 * Turns pac's text tables into data for `pnpm dv:pull`. pac prints a header line, then one line
 * per row, each column starting where its header starts.
 */

/** Rows of a pac table as objects keyed by header; [] when there is no header. */
export function parseTable(output) {
  const lines = output.split(/\r?\n/).filter((line) => line.trim() && !/^[-\s]+$/.test(line));
  const header = lines.shift();
  if (!header) return [];
  const starts = [...header.matchAll(/\S+/g)].map((m) => ({ name: m[0], at: m.index }));
  return lines.map((line) =>
    Object.fromEntries(starts.map((col, i) => [col.name, line.slice(col.at, starts[i + 1]?.at ?? line.length).trim()])),
  );
}

/** A number when the text is one, else the text; "" becomes null. */
const valueOf = (text) => (text === "" ? null : /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : text);

/** The mock-data entry of a table: entity set, id column, name column and up to `records` rows. */
export function mockTable(entityRow, rows, { idField, nameField }) {
  const table = { entitySet: entityRow.entitysetname, idField, records: [] };
  if (nameField) table.nameField = nameField;
  table.records = rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, valueOf(v)])));
  return table;
}

/**
 * Choice options from stringmap rows: { "<table>.<column>": [[value, labelEn, labelFr?], …] },
 * sorted by value. Pairs English (1033) and French (1036) labels when both are returned.
 */
export function mockChoices(table, rows) {
  const byColumn = new Map();
  for (const row of rows) {
    const key = `${table}.${row.attributename}`;
    let values = byColumn.get(key);
    if (!values) {
      values = new Map();
      byColumn.set(key, values);
    }
    const num = Number(row.attributevalue);
    const entry = values.get(num) ?? {};
    if (String(row.langid) === "1036") entry.fr = row.value;
    else if (String(row.langid) === "1033") entry.en = row.value;
    else entry.en ??= row.value;
    values.set(num, entry);
  }
  const choices = {};
  for (const [key, values] of byColumn) {
    choices[key] = [...values.entries()]
      .sort(([a], [b]) => a - b)
      .map(([num, { en, fr }]) => (fr ? [num, en ?? fr, fr] : [num, en ?? ""]));
  }
  return choices;
}

/** The config.ts snippet for a feature that writes to `table`. */
export function configSnippet(table, entitySet, columns) {
  const camel = (name) => name.replace(/^[a-z]+_/, "").replace(/_([a-z])/g, (_m, c) => c.toUpperCase());
  const lines = columns.map((column) => `      ${camel(column)}: "${column}",`);
  return [
    "  target: {",
    `    table: "${table}", // Web API entity set: ${entitySet}`,
    "    columns: {",
    ...lines,
    "    },",
    "  },",
  ].join("\n");
}

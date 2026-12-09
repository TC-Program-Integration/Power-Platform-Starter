/**
 * Turns dist/schema.json (written by pnpm build from schema/) into the shape of a feature's
 * schema.ts, so pnpm test:dataverse checks that an environment has every table, column, choice
 * value, status reason and N:N relationship of the schema. Read-only, like the other checks.
 */
import type { FeatureSchema } from "@core/schema";

interface Option {
  value: number;
}
interface ColumnJson {
  logicalName: string;
  type: string;
  choice?: { local?: { options: Option[] }; global?: string };
}
interface TableJson {
  logicalName: string;
  primary: ColumnJson;
  columns: ColumnJson[];
  status?: { active: Option[]; inactive: Option[] };
}
interface RelationshipJson {
  kind: string;
  referencing?: string;
  intersect?: string;
  lookup?: { logicalName: string };
}
/** The parts of dist/schema.json the checks use. */
export interface SchemaJson {
  choices: { logicalName: string; options: Option[] }[];
  tables: TableJson[];
  relationships: RelationshipJson[];
}

/** The expectations of a dist/schema.json, as one more "feature" named schema.json. */
export function expectationsOf(json: SchemaJson): FeatureSchema {
  const globalValues = new Map(json.choices.map((c) => [c.logicalName, c.options.map((o) => o.value)]));
  const lookups = json.relationships.filter((r) => r.lookup && r.referencing);
  return {
    feature: "schema.json",
    tables: json.tables.map((t) => ({
      table: t.logicalName,
      columns: [
        t.primary.logicalName,
        ...t.columns.map((c) => c.logicalName),
        ...lookups.filter((r) => r.referencing === t.logicalName).map((r) => r.lookup?.logicalName ?? ""),
      ],
    })),
    choices: json.tables.flatMap((t) => [
      ...t.columns
        .filter((c) => c.choice)
        .map((c) => ({
          table: t.logicalName,
          column: c.logicalName,
          values: c.choice?.local?.options.map((o) => o.value) ?? globalValues.get(c.choice?.global ?? "") ?? [],
        })),
      ...(t.status && t.status.active.length + t.status.inactive.length > 0
        ? [
            {
              table: t.logicalName,
              column: "statuscode",
              values: [...t.status.active, ...t.status.inactive].map((o) => o.value),
            },
          ]
        : []),
    ]),
    relationships: json.relationships
      .filter((r) => r.kind === "manyToMany" && r.intersect)
      .map((r) => ({ schemaName: r.intersect ?? "" })),
  };
}

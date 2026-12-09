/**
 * Collects every feature's schema.ts (src/features/<name>/schema.ts), so a new feature is
 * checked as soon as it has one, and dist/schema.json when the project defines its tables in
 * schema/ (run pnpm build or pnpm schema:build first).
 */
import fs from "node:fs";
import type { FeatureSchema } from "@core/schema";
import { expectationsOf, type SchemaJson } from "./schema-json";

const modules = import.meta.glob<{ schema: FeatureSchema }>("../../src/features/*/schema.ts", { eager: true });
const schemaJson = "dist/schema.json";
export const schemas: FeatureSchema[] = [
  ...Object.values(modules).map((module) => module.schema),
  ...(fs.existsSync(schemaJson) ? [expectationsOf(JSON.parse(fs.readFileSync(schemaJson, "utf8")) as SchemaJson)] : []),
];

export const tables = schemas.flatMap((s) => s.tables.map((t) => ({ ...t, usedBy: s.feature })));
export const choices = schemas.flatMap((s) => (s.choices ?? []).map((c) => ({ ...c, usedBy: s.feature })));
export const choiceValues = choices.filter((c) => c.values?.length);
export const choiceLabels = choices.flatMap((c) => (c.labels ?? []).map((label) => ({ ...c, label })));
export const records = schemas.flatMap((s) => (s.records ?? []).map((r) => ({ ...r, usedBy: s.feature })));
export const relationships = schemas.flatMap((s) => (s.relationships ?? []).map((r) => ({ ...r, usedBy: s.feature })));

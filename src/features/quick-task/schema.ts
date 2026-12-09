/**
 * @file schema.ts
 * @description What the Quick task feature expects to find in Dataverse. `pnpm test:dataverse`
 * checks every feature's schema.ts against the real environment, so a renamed column or a
 * deleted choice is caught before users see it.
 */

import type { FeatureSchema } from "@core/schema";
import { QuickTaskConfig as Config } from "./config";

const { table, columns } = Config.target;

export const schema: FeatureSchema = {
  feature: "quick-task",
  tables: [{ table, columns: Object.values(columns) }],
  choices: [{ table, column: columns.priority }],
};

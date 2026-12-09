/**
 * @file fields.ts
 * @description The Quick task form's fields as data: id, label, required message and where the
 * options come from. The page draws them by name (<Field name="..." />) and the required check
 * reads the same specs. Dataverse names are in config.ts.
 */

import { choice, date, text } from "@ui";
import { QuickTaskConfig as Config } from "../config";

const { table, columns } = Config.target;

export const fieldSpecs = {
  subject: text({ id: "subject", label: { en: "Subject", fr: "Sujet" }, required: true, maxLength: 200 }),
  priority: choice({
    id: "priority",
    label: { en: "Priority", fr: "Priorité" },
    table,
    column: columns.priority,
    placeholder: { en: "Select a priority", fr: "Sélectionnez une priorité" },
  }),
  dueDate: date({ id: "dueDate", label: { en: "Due date", fr: "Date d’échéance" } }),
  description: text({ id: "description", label: { en: "Description", fr: "Description" }, rows: 4 }),
};

/** The name of a field of the form. */
export type FieldName = keyof typeof fieldSpecs;

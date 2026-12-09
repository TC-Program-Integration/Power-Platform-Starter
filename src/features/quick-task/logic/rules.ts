/**
 * @file rules.ts
 * @description The Quick task form's values and validation. Pure functions with no DOM or
 * Dataverse access, so they are tested directly (test/unit/quick-task.test.tsx).
 * Required fields are checked by the page (checkRequired); these are the other rules.
 */

/** The languages validation messages are written in. */
export type RuleLanguage = "en" | "fr";

/** The values the Quick task form collects. */
export interface QuickTaskValues {
  subject: string;
  description: string;
  /** yyyy-mm-dd, or null when not set. */
  dueDate: string | null;
  /** A priority option value, or null when not chosen. */
  priority: number | null;
}

/** A rule that failed, and the field to show it on. */
export interface Problem {
  field: keyof QuickTaskValues;
  message: string;
}

const messages = {
  en: {
    subjectLength: "The subject must be 200 characters or fewer.",
    dueDatePast: "The due date cannot be in the past.",
  },
  fr: {
    subjectLength: "Le sujet ne doit pas dépasser 200 caractères.",
    dueDatePast: "La date d’échéance ne peut pas être dans le passé.",
  },
} as const;

/** Returns the first problem with the values in `language` (default English), or null when they can be saved. */
export function validate(
  values: QuickTaskValues,
  today: Date = new Date(),
  language: RuleLanguage = "en",
): Problem | null {
  const text = messages[language];
  if (values.subject.length > 200) return { field: "subject", message: text.subjectLength };
  if (values.dueDate && values.dueDate < today.toISOString().slice(0, 10)) {
    return { field: "dueDate", message: text.dueDatePast };
  }
  return null;
}

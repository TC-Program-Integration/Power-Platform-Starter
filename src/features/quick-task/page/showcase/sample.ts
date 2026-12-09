/**
 * @file sample.ts
 * @description Made-up tasks the component showcase draws; nothing here comes from Dataverse.
 */

import type { Language } from "@ui";

/** A task as the showcase lists it. */
export interface SampleTask {
  id: string;
  name: string;
  team: string;
  cost: number;
  status: "Open" | "Done" | "Late";
}

const teams = {
  en: ["Sales", "Support", "Finance"],
  fr: ["Ventes", "Soutien", "Finances"],
} as const;
const statuses: SampleTask["status"][] = ["Open", "Done", "Late"];
const statusNames = {
  en: { Open: "Open", Done: "Done", Late: "Late" },
  fr: { Open: "Ouverte", Done: "Terminée", Late: "En retard" },
} as const;

/** Localized label for a sample task's status. */
export function statusLabel(status: SampleTask["status"], language: Language): string {
  return statusNames[language][status];
}

/** Twenty-three sample tasks in `language` (enough for three pages of ten). */
export function sampleTasksFor(language: Language): SampleTask[] {
  const prefix = language === "fr" ? "Tâche" : "Task";
  const teamNames = teams[language];
  return Array.from({ length: 23 }, (_, i) => ({
    id: `T-${String(i + 1).padStart(3, "0")}`,
    name: `${prefix} ${String(i + 1)}`,
    team: teamNames[i % teamNames.length],
    cost: ((i * 37) % 90) + 10,
    status: statuses[(i * 7) % statuses.length],
  }));
}

/** Twenty-three English sample tasks, kept as the default constant. */
export const sampleTasks: SampleTask[] = sampleTasksFor("en");

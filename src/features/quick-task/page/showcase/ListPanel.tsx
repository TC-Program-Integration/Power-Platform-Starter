/**
 * @file ListPanel.tsx
 * @description Showcase panel: ItemList with a multiple selection, paged with Pagination.
 */

import { useState } from "react";
import { Badge, ItemList, type BadgeTone, type ListItem, Pagination, paginate, useLanguage } from "@ui";
import { type SampleTask, sampleTasksFor, statusLabel } from "./sample";
import "./showcase.css";

const tones: Record<SampleTask["status"], BadgeTone> = { Open: "accent", Done: "success", Late: "error" };
const pageSize = 10;

/** The sample tasks ten at a time; Space selects, Enter opens (shown below the list). */
export function ListPanel() {
  const { language } = useLanguage();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [opened, setOpened] = useState("");
  const tasks = sampleTasksFor(language);
  const items: ListItem[] = paginate(tasks, pageSize, page).map((task) => ({
    id: task.id,
    primary: task.name,
    secondary: `${task.team} - ${task.id}`,
    badge: <Badge tone={tones[task.status]}>{statusLabel(task.status, language)}</Badge>,
  }));
  const none = language === "fr" ? "aucune" : "none";
  const summary = selected.length === 0 ? none : selected.join(", ");
  const openedNote = opened ? (language === "fr" ? `Ouverte : ${opened}.` : `Opened ${opened}.`) : "";

  return (
    <div className="qt-stack">
      <ItemList
        label={language === "fr" ? "Tâches" : "Tasks"}
        items={items}
        selection="multiple"
        selected={selected}
        onSelect={setSelected}
        onOpen={setOpened}
      />
      <Pagination total={tasks.length} pageSize={pageSize} page={page} onPage={setPage} />
      <p className="qt-note">
        {language === "fr" ? `Sélection : ${summary}.` : `Selected: ${summary}.`} {openedNote}
      </p>
    </div>
  );
}

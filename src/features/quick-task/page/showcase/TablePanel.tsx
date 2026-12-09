/**
 * @file TablePanel.tsx
 * @description Showcase panel: DataTable with sortable columns and row selection.
 */

import { useState } from "react";
import { Badge, type BadgeTone, type Column, DataTable, useLanguage } from "@ui";
import { type SampleTask, sampleTasksFor, statusLabel } from "./sample";
import "./showcase.css";

const tones: Record<SampleTask["status"], BadgeTone> = { Open: "accent", Done: "success", Late: "error" };

/** The first eight sample tasks; click a header to sort. */
export function TablePanel() {
  const { language } = useLanguage();
  const [selected, setSelected] = useState<string[]>([]);
  const fr = language === "fr";
  const columns: Column<SampleTask>[] = [
    { key: "name", header: fr ? "Tâche" : "Task", sortValue: (t) => t.name },
    { key: "team", header: fr ? "Équipe" : "Team", sortValue: (t) => t.team },
    {
      key: "cost",
      header: fr ? "Coût" : "Cost",
      align: "right",
      sortValue: (t) => t.cost,
      render: (t) => (fr ? `${String(t.cost)} $` : `$${String(t.cost)}`),
    },
    {
      key: "status",
      header: fr ? "Statut" : "Status",
      sortValue: (t) => statusLabel(t.status, language),
      render: (t) => <Badge tone={tones[t.status]}>{statusLabel(t.status, language)}</Badge>,
    },
  ];
  const countNote = fr
    ? `${selected.length} ${selected.length === 1 ? "sélectionnée" : "sélectionnées"}.`
    : `${selected.length} selected.`;
  return (
    <div className="qt-stack">
      <DataTable
        caption={fr ? "Tâches" : "Tasks"}
        columns={columns}
        rows={sampleTasksFor(language).slice(0, 8)}
        rowKey={(t) => t.id}
        selectable
        selected={selected}
        onSelect={setSelected}
      />
      <p className="qt-note">{countNote}</p>
    </div>
  );
}

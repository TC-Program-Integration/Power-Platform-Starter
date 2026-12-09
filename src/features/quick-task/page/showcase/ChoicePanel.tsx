/**
 * @file ChoicePanel.tsx
 * @description Showcase panel: SegmentedControl, one choice of a few shown as joined buttons, with words and
 * icon-only.
 */

import { useState } from "react";
import { Alert, CalendarIcon, SegmentedControl, TableListIcon, useLanguage } from "@ui";
import "./showcase.css";

/** How the tasks are shown. */
type Layout = "list" | "calendar";

const text = {
  en: {
    showAs: "Show as",
    list: "List",
    calendar: "Calendar",
    chosen: (layout: Layout) => `Chosen: ${layout}.`,
  },
  fr: {
    showAs: "Afficher en",
    list: "Liste",
    calendar: "Calendrier",
    chosen: (layout: Layout) => `Choix : ${layout === "list" ? "liste" : "calendrier"}.`,
  },
} as const;

/** The same choice drawn with words and as icons only. */
export function ChoicePanel() {
  const t = text[useLanguage().language];
  const [layout, setLayout] = useState<Layout>("list");
  const options = [
    { value: "list" as const, label: t.list, icon: <TableListIcon /> },
    { value: "calendar" as const, label: t.calendar, icon: <CalendarIcon /> },
  ];
  return (
    <div className="qt-stack">
      <div className="qt-inline">
        <SegmentedControl
          id="showcase-layout"
          label={t.showAs}
          showLabel
          value={layout}
          options={options}
          onChange={setLayout}
        />
        <SegmentedControl
          id="showcase-layout-compact"
          label={t.showAs}
          compact
          value={layout}
          options={options}
          onChange={setLayout}
        />
      </div>
      <Alert>{t.chosen(layout)}</Alert>
    </div>
  );
}

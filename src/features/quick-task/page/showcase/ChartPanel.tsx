/**
 * @file ChartPanel.tsx
 * @description Showcase panel: Chart (bar, line, doughnut) fed by countBy and sumBy.
 */

import { useMemo, useState } from "react";
import { Chart, type ChartType, countBy, sumBy, useLanguage } from "@ui";
import { sampleTasksFor, statusLabel } from "./sample";
import "./showcase.css";

const kinds = {
  en: [
    { type: "bar" as ChartType, label: "Bar" },
    { type: "line" as ChartType, label: "Line" },
    { type: "doughnut" as ChartType, label: "Doughnut" },
  ],
  fr: [
    { type: "bar" as ChartType, label: "Barres" },
    { type: "line" as ChartType, label: "Courbe" },
    { type: "doughnut" as ChartType, label: "Anneau" },
  ],
} as const;

/** Tasks per status, or cost per team; the buttons change the chart type. */
export function ChartPanel() {
  const { language } = useLanguage();
  const fr = language === "fr";
  const [type, setType] = useState<ChartType>("bar");
  const tasks = useMemo(
    () => sampleTasksFor(language).map((t) => ({ ...t, statusText: statusLabel(t.status, language) })),
    [language],
  );
  const perStatus = useMemo(() => countBy(tasks, "statusText"), [tasks]);
  const costPerTeam = useMemo(() => sumBy(tasks, "team", (t) => t.cost), [tasks]);
  const datasets = useMemo(() => [{ label: fr ? "Tâches" : "Tasks", data: perStatus.data }], [fr, perStatus]);
  const costDatasets = useMemo(() => [{ label: fr ? "Coût" : "Cost", data: costPerTeam.data }], [costPerTeam, fr]);
  const statusTitle = fr ? "Tâches par statut" : "Tasks per status";
  const costTitle = fr ? "Coût par équipe" : "Cost per team";

  return (
    <div className="qt-stack">
      <div className="qt-inline" role="group" aria-label={fr ? "Type de graphique" : "Chart type"}>
        {kinds[language].map((kind) => (
          <label key={kind.type}>
            <input
              type="radio"
              name="chart-type"
              checked={type === kind.type}
              onChange={() => {
                setType(kind.type);
              }}
            />{" "}
            {kind.label}
          </label>
        ))}
      </div>
      <Chart type={type} ariaLabel={statusTitle} title={statusTitle} labels={perStatus.labels} datasets={datasets} />
      <Chart type="bar" ariaLabel={costTitle} title={costTitle} labels={costPerTeam.labels} datasets={costDatasets} />
    </div>
  );
}

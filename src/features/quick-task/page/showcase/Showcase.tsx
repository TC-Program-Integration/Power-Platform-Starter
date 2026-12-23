/**
 * @file Showcase.tsx
 * @description The component showcase: every UI kit component beyond the form fields, drawn with
 * sample data in tabs. This feature is where each new kit component is demonstrated.
 */

import { Section, Tabs, useLanguage } from "@ui";
import { ActionsPanel } from "./ActionsPanel";
import { ChartPanel } from "./ChartPanel";
import { ChoicePanel } from "./ChoicePanel";
import { DialogPanel } from "./DialogPanel";
import { FeedbackPanel } from "./FeedbackPanel";
import { ListPanel } from "./ListPanel";
import { OverlayPanel } from "./OverlayPanel";
import { SchedulerPanel } from "./SchedulerPanel";
import { TablePanel } from "./TablePanel";

const labels = {
  en: {
    title: "Component showcase",
    actions: "Buttons",
    feedback: "Feedback",
    list: "List",
    table: "Table",
    chart: "Charts",
    dialog: "Dialog",
    overlay: "Overlays",
    choice: "Choice",
    scheduler: "Scheduler",
  },
  fr: {
    title: "Vitrine des composants",
    actions: "Boutons",
    feedback: "Rétroaction",
    list: "Liste",
    table: "Tableau",
    chart: "Graphiques",
    dialog: "Dialogue",
    overlay: "Superpositions",
    choice: "Choix",
    scheduler: "Calendrier",
  },
} as const;

/** The showcase section under the form. Add a panel here for each new component. */
export function Showcase() {
  const t = labels[useLanguage().language];
  const tabs = [
    { id: "showcase-feedback", label: t.feedback, content: <FeedbackPanel /> },
    { id: "showcase-actions", label: t.actions, content: <ActionsPanel /> },
    { id: "showcase-list", label: t.list, content: <ListPanel /> },
    { id: "showcase-table", label: t.table, content: <TablePanel /> },
    { id: "showcase-chart", label: t.chart, content: <ChartPanel /> },
    { id: "showcase-dialog", label: t.dialog, content: <DialogPanel /> },
    { id: "showcase-overlay", label: t.overlay, content: <OverlayPanel /> },
    { id: "showcase-choice", label: t.choice, content: <ChoicePanel /> },
    { id: "showcase-scheduler", label: t.scheduler, content: <SchedulerPanel /> },
  ];
  return (
    <Section title={t.title}>
      <Tabs label={t.title} tabs={tabs} />
    </Section>
  );
}

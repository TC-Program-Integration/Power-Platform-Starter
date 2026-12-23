/**
 * @file FeedbackPanel.tsx
 * @description Showcase panel: Alert, Spinner, Badge and DescriptionList.
 */

import { Alert, Badge, DescriptionList, Spinner, useLanguage } from "@ui";
import "./showcase.css";

const text = {
  en: {
    infoTitle: "Heads up",
    infoBody: "Offices are closed on Monday.",
    saved: "The task was saved.",
    warnTitle: "Check the date",
    warnBody: "The due date is in the past.",
    errorBody: "Saving failed: the server did not answer.",
    loading: "Loading customers...",
    badges: ["Draft", "New", "Approved", "Late", "Rejected"],
    owner: "Owner",
    team: "Team",
    teamValue: "Support",
    dueDate: "Due date",
    description: "Description",
  },
  fr: {
    infoTitle: "À noter",
    infoBody: "Les bureaux sont fermés lundi.",
    saved: "La tâche a été enregistrée.",
    warnTitle: "Vérifiez la date",
    warnBody: "La date d’échéance est dans le passé.",
    errorBody: "Échec de l’enregistrement : le serveur n’a pas répondu.",
    loading: "Chargement des clients…",
    badges: ["Brouillon", "Nouveau", "Approuvé", "En retard", "Rejeté"],
    owner: "Responsable",
    team: "Équipe",
    teamValue: "Soutien",
    dueDate: "Date d’échéance",
    description: "Description",
  },
} as const;

/** Alerts of every kind, a spinner, badges of every tone and a description list. */
export function FeedbackPanel() {
  const t = text[useLanguage().language];
  return (
    <div className="qt-stack">
      <Alert title={t.infoTitle}>{t.infoBody}</Alert>
      <Alert kind="success">{t.saved}</Alert>
      <Alert kind="warning" title={t.warnTitle}>
        {t.warnBody}
      </Alert>
      <Alert kind="error">{t.errorBody}</Alert>
      <Spinner label={t.loading} />
      <Spinner block />
      <div className="qt-inline">
        <Badge>{t.badges[0]}</Badge>
        <Badge tone="accent">{t.badges[1]}</Badge>
        <Badge tone="success">{t.badges[2]}</Badge>
        <Badge tone="warning">{t.badges[3]}</Badge>
        <Badge tone="error">{t.badges[4]}</Badge>
      </div>
      <DescriptionList
        columns={2}
        items={[
          { label: t.owner, value: "Ada Lovelace" },
          { label: t.team, value: t.teamValue },
          { label: t.dueDate, value: "2026-11-01" },
          { label: t.description, value: "" },
        ]}
      />
    </div>
  );
}

/**
 * @file DialogPanel.tsx
 * @description Showcase panel: ConfirmDialog opened from a button.
 */

import { useState } from "react";
import { Alert, Button, ConfirmDialog, useLanguage } from "@ui";
import "./showcase.css";

const text = {
  en: {
    open: "Delete the task...",
    title: "Delete this task?",
    confirm: "Delete",
    body: "This cannot be undone.",
    deleted: "Deleted (not really: this is a showcase).",
    cancelled: "Cancelled.",
  },
  fr: {
    open: "Supprimer la tâche…",
    title: "Supprimer cette tâche ?",
    confirm: "Supprimer",
    body: "Cette action est irréversible.",
    deleted: "Supprimée (pas vraiment : ceci est une démonstration).",
    cancelled: "Annulé.",
  },
} as const;

/** A button that asks before "deleting" something; the answer is shown under it. */
export function DialogPanel() {
  const t = text[useLanguage().language];
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<"" | "deleted" | "cancelled">("");
  const close = (next: "deleted" | "cancelled") => {
    setOpen(false);
    setOutcome(next);
  };

  return (
    <div className="qt-stack">
      <div>
        <Button
          id="showcase-delete"
          secondary
          danger
          onClick={() => {
            setOpen(true);
          }}
        >
          {t.open}
        </Button>
      </div>
      {outcome ? <Alert>{t[outcome]}</Alert> : null}
      <ConfirmDialog
        open={open}
        title={t.title}
        confirmLabel={t.confirm}
        danger
        onConfirm={() => {
          close("deleted");
        }}
        onCancel={() => {
          close("cancelled");
        }}
      >
        {t.body}
      </ConfirmDialog>
    </div>
  );
}

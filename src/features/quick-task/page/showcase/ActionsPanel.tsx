/**
 * @file ActionsPanel.tsx
 * @description Showcase panel: Button in its variants (neutral secondary, outline accent, icon-only subtle)
 * and the footer action bar of a dialog, drawn as a framed preview.
 */

import { Button, useLanguage } from "@ui";
import "./showcase.css";

const text = {
  en: {
    note: "A dialog ends with a footer bar: the actions stay in view while the body scrolls.",
    frame: "Footer of a dialog",
    save: "Submit",
    cancel: "Discard",
    print: "Print",
    addNote: "Add a note",
  },
  fr: {
    note: "Un dialogue se termine par une barre de pied : les actions restent visibles pendant que le contenu défile.",
    frame: "Pied d’un dialogue",
    save: "Soumettre",
    cancel: "Abandonner",
    print: "Imprimer",
    addNote: "Ajouter une note",
  },
} as const;

/** A printer icon drawn inline; it is decorative because the button has its own label. */
function PrintGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="M4 6V2h8v4M4 12H2V6h12v6h-2M4 9h8v5H4z" strokeLinejoin="round" />
    </svg>
  );
}

/** Primary, neutral secondary, outline accent and icon-only subtle buttons, in a framed dialog footer. */
export function ActionsPanel() {
  const t = text[useLanguage().language];
  return (
    <div className="qt-stack">
      <p className="qt-note">{t.note}</p>
      <div className="qt-frame" role="group" aria-label={t.frame}>
        <div className="pp-page-footer">
          <div className="pp-page-footer-start">
            <Button variant="subtle" iconOnly icon={<PrintGlyph />}>
              {t.print}
            </Button>
            <Button variant="secondary" className="pp-outline-accent">
              {t.addNote}
            </Button>
          </div>
          <div className="pp-page-footer-end">
            <Button variant="secondary">{t.cancel}</Button>
            <Button>{t.save}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

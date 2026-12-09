/**
 * @file OverlayPanel.tsx
 * @description Showcase panel: Modal (any content in a dialog), MenuButton (a small menu of actions) and
 * SettingsButton (the gear that opens the display preferences).
 */

import { useState } from "react";
import { Alert, Button, MenuButton, Modal, MoreIcon, PrintIcon, SettingsButton, TagIcon, useLanguage } from "@ui";
import "./showcase.css";

const text = {
  en: {
    openModal: "Open a modal...",
    moreActions: "More actions",
    print: "Print",
    tag: "Tag",
    chosen: (item: string) => `Menu: ${item} chosen.`,
    note: "The modal takes any content, traps the focus and closes with Escape. The menu button is for the actions used now and then. The gear opens the theme, motion and density preferences.",
    modalTitle: "A modal",
    close: "Close",
    modalBody: "Any content goes here: a list, a calendar, a form.",
  },
  fr: {
    openModal: "Ouvrir une fenêtre…",
    moreActions: "Plus d’actions",
    print: "Imprimer",
    tag: "Étiqueter",
    chosen: (item: string) => `Menu : « ${item} » choisi.`,
    note: "La fenêtre modale accepte tout contenu, garde le focus et se ferme avec Échap. Le bouton de menu regroupe les actions occasionnelles. L’engrenage ouvre les préférences de langue, de thème et d’accessibilité.",
    modalTitle: "Une fenêtre modale",
    close: "Fermer",
    modalBody: "Tout contenu peut s’afficher ici : une liste, un calendrier, un formulaire.",
  },
} as const;

/** The three overlays, each with what it did shown under them. */
export function OverlayPanel() {
  const t = text[useLanguage().language];
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<"" | "print" | "tag">("");

  return (
    <div className="qt-stack">
      <div className="qt-inline">
        <Button
          id="showcase-open-modal"
          secondary
          onClick={() => {
            setOpen(true);
          }}
        >
          {t.openModal}
        </Button>
        <MenuButton
          id="showcase-menu"
          label={t.moreActions}
          icon={<MoreIcon />}
          items={[
            {
              id: "print",
              label: t.print,
              icon: <PrintIcon />,
              onSelect: () => {
                setChosen("print");
              },
            },
            {
              id: "tag",
              label: t.tag,
              icon: <TagIcon />,
              onSelect: () => {
                setChosen("tag");
              },
            },
          ]}
        />
        <SettingsButton />
      </div>
      {chosen ? <Alert>{t.chosen(t[chosen])}</Alert> : null}
      <p className="qt-note">{t.note}</p>
      <Modal
        id="showcase-modal"
        open={open}
        title={t.modalTitle}
        closeLabel={t.close}
        onClose={() => {
          setOpen(false);
        }}
      >
        <p>{t.modalBody}</p>
      </Modal>
    </div>
  );
}

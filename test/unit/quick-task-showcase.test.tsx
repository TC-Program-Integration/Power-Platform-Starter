import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@ui";
import { ActionsPanel } from "../../src/features/quick-task/page/showcase/ActionsPanel";
import { ChoicePanel } from "../../src/features/quick-task/page/showcase/ChoicePanel";
import { FeedbackPanel } from "../../src/features/quick-task/page/showcase/FeedbackPanel";
import { DialogPanel } from "../../src/features/quick-task/page/showcase/DialogPanel";
import { ListPanel } from "../../src/features/quick-task/page/showcase/ListPanel";
import { OverlayPanel } from "../../src/features/quick-task/page/showcase/OverlayPanel";
import { SchedulerPanel } from "../../src/features/quick-task/page/showcase/SchedulerPanel";
import { TablePanel } from "../../src/features/quick-task/page/showcase/TablePanel";

vi.setConfig({ testTimeout: 20_000 });

// jsdom has no layout and no elementFromPoint, which the calendar library asks on every mouse press
beforeAll(() => {
  Object.defineProperty(document, "elementFromPoint", { value: () => null, configurable: true });
});
afterAll(() => {
  Reflect.deleteProperty(document, "elementFromPoint");
});

/** Draws a panel in French. */
const french = (panel: React.ReactNode) => render(<LanguageProvider initial="fr">{panel}</LanguageProvider>);

describe("the quick-task showcase panels", () => {
  it("asks before deleting, and says what was answered", async () => {
    const user = userEvent.setup();
    render(<DialogPanel />);
    await user.click(screen.getByRole("button", { name: "Delete the task..." }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(screen.getByText("Deleted (not really: this is a showcase).")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Delete the task..." }));
    await user.keyboard("{Escape}");
    expect(screen.getByText("Cancelled.")).toBeTruthy();
  });

  it("sorts the table and counts the selected rows, in English and in French", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<TablePanel />);
    await user.click(screen.getByRole("button", { name: /^Cost/ }));
    await user.click(screen.getByRole("button", { name: /^Status/ }));
    await user.click(screen.getAllByRole("checkbox")[1]);
    expect(screen.getByText("1 selected.")).toBeTruthy();
    expect(screen.getAllByText(/^\$\d/).length).toBeGreaterThan(0);
    unmount();
    french(<TablePanel />);
    await user.click(screen.getAllByRole("checkbox")[1]);
    expect(screen.getByText("1 sélectionnée.")).toBeTruthy();
    await user.click(screen.getAllByRole("checkbox")[2]);
    expect(screen.getByText("2 sélectionnées.")).toBeTruthy();
    expect(screen.getAllByText(/^\d+ \$$/).length).toBeGreaterThan(0);
  });

  it("moves a calendar entry from the keyboard and says where, in French", async () => {
    const user = userEvent.setup();
    french(<SchedulerPanel />);
    const bar = (await screen.findAllByRole("button", { name: /^TC-1042 Montréal/ }))[0];
    bar.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByText(/^e1 déplacé au \d{4}-\d{2}-\d{2}\.$/)).toBeTruthy();
  });

  it("closes the modal with its button and shows the other menu item", async () => {
    const user = userEvent.setup();
    render(<OverlayPanel />);
    await user.click(screen.getByRole("button", { name: "Open a modal..." }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Print" }));
    expect(screen.getByText("Menu: Print chosen.")).toBeTruthy();
  });

  it("draws the list and the choice in French", async () => {
    const user = userEvent.setup();
    french(
      <>
        <ListPanel />
        <ChoicePanel />
      </>,
    );
    expect(screen.getByText("Choix : liste.")).toBeTruthy();
    await user.click(screen.getAllByRole("radio", { name: "Calendrier" })[0]);
    expect(screen.getByText("Choix : calendrier.")).toBeTruthy();
    expect(screen.getByText(/Sélection : aucune\./)).toBeTruthy();
    await user.click(screen.getAllByRole("option")[0]);
    expect(screen.queryByText(/Sélection : aucune\./)).toBeNull();
    await user.keyboard("{Enter}");
    expect(screen.getByText(/Ouverte : /)).toBeTruthy();
  });

  it("draws the dialog footer with its button variants, in French", () => {
    const { container } = render(
      <LanguageProvider initial="fr">
        <ActionsPanel />
      </LanguageProvider>,
    );
    const footer = container.querySelector(".pp-page-footer");
    expect(footer?.querySelector(".pp-page-footer-start")).toBeTruthy();
    expect(footer?.querySelector(".pp-page-footer-end")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Imprimer" }).classList).toContain("pp-icon-only");
    expect(screen.getByRole("button", { name: "Imprimer" }).querySelector("svg")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ajouter une note" }).classList).toContain("pp-outline-accent");
    expect(screen.getByRole("button", { name: "Abandonner" }).classList).toContain("pp-secondary");
    expect(screen.getByRole("button", { name: "Soumettre" }).classList).toContain("pp-button");
  });

  it("shows the four alert kinds with their icons and a block spinner", () => {
    const { container } = render(<FeedbackPanel />);
    expect(container.querySelectorAll(".pp-alert")).toHaveLength(4);
    expect(container.querySelectorAll(".pp-alert svg")).toHaveLength(4);
    expect(container.querySelector(".pp-spinner-block")).toBeTruthy();
  });
});

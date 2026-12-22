import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@ui";
import { QuickTaskPage } from "../../src/features/quick-task/page/QuickTaskPage";
import { Ids, installMockDataverse, openWithRecord } from "../helpers/mockDataverse";

vi.mock("chart.js", async () => (await import("../helpers/fakeChartJs")).fakeChartJs);
// Its setup renders the whole page, slow on a busy machine (pnpm check runs web and flows side by side)
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

describe("quick-task in French", () => {
  const field = (id: string) => document.getElementById(id) as HTMLInputElement & HTMLSelectElement;

  beforeEach(async () => {
    localStorage.clear();
    installMockDataverse((data) => {
      data.user.languageId = 1036;
      data.choices = {
        "task.prioritycode": [
          [0, "Low", "Basse"],
          [1, "Normal", "Normale"],
          [2, "High", "Haute"],
        ],
      };
    });
    openWithRecord("account", Ids.account);
    render(
      <LanguageProvider>
        <QuickTaskPage />
      </LanguageProvider>,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Enregistrer" })).toBeEnabled());
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.lang = "";
  });

  it("renders French labels and options, switches live, and validates in French", async () => {
    expect(screen.getByRole("heading", { name: "Tâche rapide" })).toBeVisible();
    expect(Array.from(field("priority").options, (o) => o.text)).toEqual([
      "Sélectionnez une priorité",
      "Basse",
      "Normale",
      "Haute",
    ]);

    // Save is pressed inside the retry: on a busy CI runner the page can finish loading after a single click and
    // reset the form, clearing the message. With an empty subject, Save only validates, so pressing it again is safe.
    await waitFor(
      () => {
        fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
        expect(field("subject-error")).toHaveTextContent("Veuillez remplir le champ « Sujet ».");
      },
      { timeout: 5_000 },
    );

    fireEvent.click(screen.getByRole("button", { name: "English" }));
    await waitFor(() => expect(field("subject-error")).toHaveTextContent("Enter subject."));
    await waitFor(() => {
      expect(Array.from(field("priority").options, (o) => o.text)).toEqual([
        "Select a priority",
        "Low",
        "Normal",
        "High",
      ]);
    });

    fireEvent.click(screen.getByRole("button", { name: "Français" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Enregistrer" })).toBeEnabled());

    fireEvent.change(field("subject"), { target: { value: "Rappeler le client" } });
    fireEvent.change(field("dueDate"), { target: { value: "2020-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(field("dueDate-error")).toHaveTextContent("La date d’échéance ne peut pas être dans le passé."),
    );

    fireEvent.change(field("dueDate"), { target: { value: "" } });
    fireEvent.change(field("priority"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(field("status")).toHaveTextContent(/Enregistré/));
    expect(screen.getByRole("button", { name: "Ouvrir l’enregistrement" })).toBeVisible();
  });

  it("renders every Showcase tab in French", () => {
    expect(screen.getByRole("group", { name: "Vitrine des composants" })).toBeVisible();
    expect(screen.getByText("Les bureaux sont fermés lundi.")).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Liste" }));
    expect(screen.getByText(/Sélection : aucune\./)).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Tableau" }));
    expect(screen.getByRole("columnheader", { name: "Statut" })).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Graphiques" }));
    expect(screen.getByRole("group", { name: "Type de graphique" })).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Dialogue" }));
    expect(screen.getByRole("button", { name: "Supprimer la tâche…" })).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Superpositions" }));
    expect(screen.getByRole("button", { name: "Ouvrir une fenêtre…" })).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Choix" }));
    expect(screen.getByText("Choix : liste.")).toBeVisible();

    fireEvent.click(screen.getByRole("tab", { name: "Calendrier" }));
    expect(screen.getByRole("button", { name: "Aujourd'hui" })).toBeVisible();
  });
});

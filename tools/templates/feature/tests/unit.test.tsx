import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Metadata } from "@core";
import { LanguageProvider } from "@ui";
import { open } from "../../src/features/__name__/command";
import { validate } from "../../src/features/__name__/logic/rules";
import { __Name__Page } from "../../src/features/__name__/page/__Name__Page";
import { schema } from "../../src/features/__name__/schema";
import { Ids, installMockDataverse, type MockDataverse, openWithRecord } from "../helpers/mockDataverse";

const valid = { subject: "Follow up", description: "", dueDate: null, priority: null };

describe("__name__ rules", () => {
  it("accepts a subject alone", () => {
    expect(validate(valid)).toBeNull();
  });

  it("limits the subject to 200 characters", () => {
    expect(validate({ ...valid, subject: "x".repeat(201) })?.field).toBe("subject");
  });

  it("rejects a due date in the past in English and French", () => {
    expect(validate({ ...valid, dueDate: "2020-01-01" }, new Date("2026-10-08"))).toEqual({
      field: "dueDate",
      message: "The due date cannot be in the past.",
    });
    expect(validate({ ...valid, dueDate: "2020-01-01" }, new Date("2026-10-08"), "fr")?.message).toContain("passé");
  });
});

describe("__name__ schema", () => {
  beforeEach(() => installMockDataverse());

  it("lists the target table's columns", () => {
    expect(schema.tables[0].columns).toContain("subject");
  });

  it("has every choice it expects in the mock data", async () => {
    for (const { table, column } of schema.choices ?? []) {
      await expect(Metadata.columnOptions(table, column)).resolves.not.toHaveLength(0);
    }
  });
});

describe("__name__ page", () => {
  let dv: MockDataverse;
  const field = (id: string) => document.getElementById(id) as HTMLInputElement & HTMLSelectElement;
  const save = () => screen.getByRole("button", { name: "Save" });

  beforeEach(async () => {
    localStorage.clear();
    dv = installMockDataverse();
    openWithRecord("account", Ids.account);
    render(
      <LanguageProvider initial="en">
        <__Name__Page />
      </LanguageProvider>,
    );
    await waitFor(() => expect(save()).toBeEnabled());
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("switches labels, options and validation errors to French", async () => {
    await userEvent.click(save());
    await waitFor(() => expect(field("subject-error")).toHaveTextContent("Enter subject."));
    await userEvent.click(screen.getByRole("button", { name: "Français" }));
    expect(screen.getByLabelText(/^Sujet/)).toBeVisible();
    await waitFor(() => expect(field("subject-error")).toHaveTextContent("Veuillez remplir le champ « Sujet »."));
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeVisible();
  });

  it("does not save without a subject", async () => {
    await userEvent.click(save());
    await waitFor(() => expect(field("subject-error")).toHaveTextContent("Enter subject."));
    expect(dv.writes()).toEqual([]);
  });

  it("shows a rule's message on its field", async () => {
    await userEvent.type(field("subject"), "Call back");
    await userEvent.type(field("dueDate"), "2020-01-01");
    await userEvent.click(save());
    await waitFor(() => expect(field("dueDate-error")).toHaveTextContent("The due date cannot be in the past."));
    expect(dv.writes()).toEqual([]);
  });

  it("creates the record linked to the source record", async () => {
    await userEvent.type(field("subject"), "Call back");
    await userEvent.selectOptions(field("priority"), "High");
    await userEvent.click(save());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Saved/));
    expect(dv.writes()).toEqual([
      expect.objectContaining({
        type: "createRecord",
        table: "task",
        payload: expect.objectContaining({
          subject: "Call back",
          prioritycode: 2,
          "regardingobjectid_account_task@odata.bind": `/accounts(${Ids.account})`,
        }),
      }),
    ]);
    expect(screen.getByRole("button", { name: "Open the record" })).toBeVisible();
  });

  it("fills the form with test data outside production", async () => {
    await userEvent.click(screen.getByRole("button", { name: "Fill with test data" }));
    expect(field("subject").value).toMatch(/^TEST /);
    expect(field("priority").value).toBe("0");
  });

  it("shows the error and lets the user retry when saving fails", async () => {
    dv.fail({ createRecord: "Network error" });
    await userEvent.type(field("subject"), "Call back");
    await userEvent.click(save());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Network error"));
    expect(save()).toBeEnabled();
  });
});

describe("__name__ command", () => {
  it("opens the page as a dialog for the form's record", async () => {
    const dv = installMockDataverse();
    const form = {
      data: { entity: { getEntityName: () => "account", getId: () => `{${Ids.account}}` } },
    } as unknown as Xrm.FormContext;
    await open(form);
    expect(dv.writes()).toEqual([
      expect.objectContaining({
        type: "navigateTo",
        payload: expect.objectContaining({
          page: expect.objectContaining({ webresourceName: expect.stringMatching(/___resource___page\.html$/) }),
        }),
      }),
    ]);
  });
});

describe("__name__ entry point", () => {
  it("draws the page into #root when the document is ready", async () => {
    installMockDataverse();
    openWithRecord("account", Ids.account);
    document.body.innerHTML = '<div id="root"></div>';
    await import("../../src/features/__name__/page/index");
    document.dispatchEvent(new Event("DOMContentLoaded"));
    await waitFor(() => expect(screen.getByRole("heading", { name: "__Title__" })).toBeVisible());
  });
});

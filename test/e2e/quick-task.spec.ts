import { expect, test } from "@playwright/test";
import { FeaturePage } from "./helpers/featurePage";

/** The Quick task page in the local preview, on test/fixtures/mock-data.json. */
test.describe("quick-task", () => {
  let page: FeaturePage;

  test.beforeEach(async ({ page: browserPage }) => {
    page = new FeaturePage(browserPage, "quick-task");
    await page.open({ table: "account", id: "a1000000-0000-0000-0000-000000000001" });
  });

  test("loads the priority options from the table metadata", async () => {
    await expect(page.field("priority").locator("option")).toHaveText(["Select a priority", "Low", "Normal", "High"]);
  });

  test("asks for a subject before saving", async () => {
    await page.click("save");
    await expect(page.field("subject-error")).toHaveText("Enter subject.");
    expect(await page.writes()).toEqual([]);
  });

  test("showcase: sorts the table, draws the charts and asks before deleting", async () => {
    await page.click("showcase-table-tab");
    const names = page.field("showcase-table-panel").locator("tbody tr td:nth-child(2)");
    await page.field("showcase-table-panel").getByRole("button", { name: /^Task/ }).click();
    await page.field("showcase-table-panel").getByRole("button", { name: /^Task/ }).click();
    await expect(names.first()).toHaveText("Task 8");

    await page.click("showcase-chart-tab");
    const canvas = page.field("showcase-chart-panel").locator("canvas").first();
    await expect(canvas).toBeVisible();
    await expect
      .poll(() =>
        canvas.evaluate((element: HTMLCanvasElement) => {
          const { data } = element.getContext("2d")!.getImageData(0, 0, element.width, element.height);
          return data.some((value) => value !== 0);
        }),
      )
      .toBe(true);

    await page.click("showcase-dialog-tab");
    await page.click("showcase-delete");
    await expect(page.field("confirm-cancel")).toBeFocused();
    await page.click("confirm-confirm");
    await expect(page.field("showcase-dialog-panel")).toContainText("Deleted");
    expect(await page.writes()).toEqual([]);
  });

  test("creates the record linked to the source record", async () => {
    await page.fill("subject", "Call back");
    await page.select("priority", "High");
    await page.click("save");
    await expect(page.field("status")).toHaveText(/Saved/);
    const [write] = await page.writes();
    expect(write.type).toBe("createRecord");
    expect(write.payload).toMatchObject({
      subject: "Call back",
      prioritycode: 2,
      "regardingobjectid_account_task@odata.bind": "/accounts(a1000000-0000-0000-0000-000000000001)",
    });
  });

  test("supports French via ?lang=fr and live language switching", async ({ page: browserPage }) => {
    await page.open({ table: "account", id: "a1000000-0000-0000-0000-000000000001", lang: "fr" });
    await expect(page.field("priority").locator("option")).toHaveText([
      "Sélectionnez une priorité",
      "Basse",
      "Normale",
      "Haute",
    ]);

    await page.click("save");
    await expect(page.field("subject-error")).toHaveText("Veuillez remplir le champ « Sujet ».");

    const frame = browserPage.frameLocator("#pageFrame");
    await frame.getByRole("button", { name: "English" }).click();
    await expect(page.field("subject-error")).toHaveText("Enter subject.");
    await frame.getByRole("button", { name: "Français" }).click();
    await expect(page.field("subject-error")).toHaveText("Veuillez remplir le champ « Sujet ».");

    await page.fill("subject", "Rappeler le client");
    await page.select("priority", "Haute");
    await page.click("save");
    await expect(page.field("status")).toHaveText(/Enregistré/);
  });
});

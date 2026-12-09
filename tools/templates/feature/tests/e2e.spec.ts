import { expect, test } from "@playwright/test";
import { FeaturePage } from "./helpers/featurePage";

/** The __Title__ page in the local preview, on test/fixtures/mock-data.json. */
test.describe("__name__", () => {
  let page: FeaturePage;

  test.beforeEach(async ({ page: browserPage }) => {
    page = new FeaturePage(browserPage, "__name__");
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
});

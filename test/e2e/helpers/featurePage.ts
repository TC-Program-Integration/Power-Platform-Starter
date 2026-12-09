import { expect, type FrameLocator, type Page } from "@playwright/test";

/**
 * Drives a feature's page inside the local preview (tools/preview.mjs), which the browser
 * tests start on test/fixtures/mock-data.json (see playwright.config.ts).
 */
export class FeaturePage {
  constructor(
    private readonly page: Page,
    private readonly feature: string,
  ) {
    // The preview shows Xrm alerts and confirms as browser dialogs; accept them so tests
    // never hang, and read them back with alerts().
    page.on("dialog", (dialog) => dialog.accept());
  }

  private get frame(): FrameLocator {
    return this.page.frameLocator("#pageFrame");
  }

  /** Opens the page as if launched from the given record, optionally as a French ("fr") or English ("en") user. */
  async open(source: { table: string; id: string; lang?: "en" | "fr" }): Promise<void> {
    const lang = source.lang ? `&lang=${source.lang}` : "";
    await this.page.goto(`/?feature=${this.feature}&table=${source.table}&id=${source.id}${lang}`);
    await expect(this.frame.locator("body")).toBeVisible();
    // Wait until the page has finished loading (its scripts enable the save button)
    await expect(this.field("save")).toBeEnabled();
  }

  field(id: string) {
    return this.frame.locator(`#${id}`);
  }

  async fill(id: string, value: string): Promise<void> {
    await this.field(id).fill(value);
  }

  async select(id: string, label: string): Promise<void> {
    await this.field(id).selectOption({ label });
  }

  async click(id: string): Promise<void> {
    await this.field(id).click();
  }

  /** Alerts and error dialogs shown so far, in order (Xrm openAlertDialog / openErrorDialog). */
  async alerts(): Promise<string[]> {
    return this.page.evaluate(() => (window as any).mockAlerts ?? []);
  }

  /**
   * Writes the page made, in order. The mock Xrm lives on the preview's host page (the
   * feature page reads it from its parent, as a dialog does in Dataverse), so they are read there.
   */
  async writes(): Promise<{ type: string; table: string; id: string; payload?: any }[]> {
    return this.page.evaluate(() => (window as any).mockWrites ?? []);
  }
}

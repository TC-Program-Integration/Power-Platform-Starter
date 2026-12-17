import { defineConfig } from "@playwright/test";

const port = 5655;

/**
 * Browser tests drive each feature's page in the local preview, on test/fixtures/mock-data.json.
 * They use the Microsoft Edge already installed on Windows (no browser download).
 * PW_CHANNEL=chrome uses Chrome instead; PW_EXECUTABLE_PATH points at any Chromium build.
 */
export default defineConfig({
  testDir: "test/e2e",
  fullyParallel: true,
  // On a developer's machine a worker per core starves the preview server and the pages, and a short-lived state
  // (a spinner, "running…") can miss the default 5 s wait: half the cores, and 10 s per assertion. CI keeps its default.
  workers: process.env.CI ? undefined : "50%",
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "test/.report" }]],
  outputDir: "test/.results",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(process.env.PW_EXECUTABLE_PATH
      ? { launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH, args: ["--no-proxy-server"] } }
      : { channel: process.env.PW_CHANNEL ?? "msedge" }),
  },
  webServer: {
    command: `node tools/preview.mjs --port ${port} --data test/fixtures/mock-data.json`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: !process.env.CI,
  },
});

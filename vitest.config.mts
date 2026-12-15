import { defineConfig } from "vitest/config";
import path from "node:path";
import config from "./webresources.config.mjs";

/** The shared web kit, as installed from npm (its source: github.com/TC-Program-Integration/power-kit). */
const kit = "node_modules/@tc-program-integration/power-kit";

// The zone of the date tests (the scheduler's), set before the workers start: a worker cannot change it on Linux.
process.env.TZ = "America/Toronto";

/** pnpm test: unit tests in jsdom, against the mock Dataverse in test/helpers. */
export default defineConfig({
  // Short import names, as in tsconfig.json and tools/features.mjs
  resolve: {
    alias: {
      "@core": path.resolve(kit, "core"),
      "@ui": path.resolve(kit, "ui"),
      "@schema-dsl": path.resolve(kit, "schema-dsl"),
      "@schema": path.resolve("schema"),
    },
  },
  define: { WEB_RESOURCE_PREFIX: JSON.stringify(config.prefix) },
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "http://localhost/" } },
    include: ["test/unit/**/*.test.{ts,tsx}"],
    setupFiles: ["test/setup.ts"],
    // The kit package is TypeScript and CSS source: vitest transforms it instead of loading it as a plain Node package.
    server: { deps: { inline: [/power-kit/] } },
    restoreMocks: true,
    // `pnpm check` runs coverage, flows and docs concurrently; 5s is too short under full CPU load on Windows.
    testTimeout: 15_000,
    hookTimeout: 15_000,
    // Builds the jsdom environment once per worker instead of once per file (about 4x faster),
    // while each test file still runs in its own context.
    pool: "vmThreads",
    // Console output (payload logs, expected warnings) is shown only for failing tests.
    silent: "passed-only",
    coverage: {
      provider: "v8",
      // The project's own code (the kit package is tested in its own repository)
      include: ["src/**/*.{ts,tsx}"],
      reporter: ["text-summary", "html"],
      reportsDirectory: "test/.coverage",
      // The floor the tests must keep. Raise it as coverage grows; a pull request that lowers coverage below it fails CI.
      thresholds: {
        statements: 90,
        lines: 90,
        functions: 90,
        branches: 85,
      },
    },
  },
});

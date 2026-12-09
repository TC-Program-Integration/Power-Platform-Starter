import { defineConfig } from "vitest/config";
import path from "node:path";
import config from "./webresources.config.mjs";

/** The shared web kit, as installed from npm (its source: github.com/TC-Program-Integration/power-kit). */
const kit = "node_modules/@tc-program-integration/power-kit";

/** pnpm test:dataverse: read-only queries against a real environment through pac. */
export default defineConfig({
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
    environment: "node",
    include: ["test/dataverse/**/*.test.ts"],
    testTimeout: 180_000,
    hookTimeout: 600_000,
    fileParallelism: false,
  },
});

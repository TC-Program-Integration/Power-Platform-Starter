import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guards the rule of the power-kit (the core, the UI kit and the schema builders): it is changed only in its own
 * repository (github.com/TC-Program-Integration/power-kit), published to npm, then taken with kit:update. A project
 * (and the starter) never keeps its own copy, patches the installed package or installs it from anywhere but npm
 * (https://tc-program-integration.github.io/docs/internal/guide/7-maintain/change-the-power-kit/).
 */
const kitPackage = "@tc-program-integration/power-kit";
const read = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
const packageJson = JSON.parse(read("package.json")) as {
  dependencies?: Record<string, string>;
  pnpm?: { patchedDependencies?: Record<string, string>; overrides?: Record<string, string> };
};

/** The TypeScript files under a folder (none when it is missing), skipping installed folders. */
function sources(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : sources(full);
    return /\.(ts|tsx|mts)$/.test(entry.name) ? [full] : [];
  });
}

describe("the power-kit is changed in the starter only", () => {
  it("keeps no copy of the core, the UI kit or the schema builders in src/", () => {
    const copies = ["core", "ui", "schema-dsl"].map((name) => `src/${name}`).filter((dir) => fs.existsSync(dir));
    expect(copies, "add it to the power-kit repository, publish, then pnpm kit:update").toEqual([]);
  });

  it("installs the power-kit from npm, at a published version", () => {
    const range = packageJson.dependencies?.[kitPackage];
    expect(range, `${kitPackage} is missing from dependencies: run pnpm kit:update`).toBeDefined();
    expect(range, "a published version (^x.y.z), not a file:, link: or git source").toMatch(/^\^?\d+\.\d+\.\d+$/);
  });

  it("does not patch or override the installed power-kit", () => {
    const patched = Object.keys(packageJson.pnpm?.patchedDependencies ?? {}).filter((name) =>
      name.includes(kitPackage),
    );
    const overridden = Object.keys(packageJson.pnpm?.overrides ?? {}).filter((name) => name.includes(kitPackage));
    const workspace = read("pnpm-workspace.yaml").includes(kitPackage);
    const patchFiles = fs.existsSync("patches")
      ? fs.readdirSync("patches").filter((file) => file.includes("power-kit"))
      : [];
    expect({ patched, overridden, workspace, patchFiles }).toEqual({
      patched: [],
      overridden: [],
      workspace: false,
      patchFiles: [],
    });
  });

  it("imports it by its short names (@core, @ui, @schema-dsl), never by a path into node_modules", () => {
    const offenders = ["src", "test", "schema"]
      .flatMap(sources)
      .filter((file) => /from "[^"]*node_modules\/@tc-program-integration/.test(read(file)));
    expect(offenders.map((file) => path.relative(".", file))).toEqual([]);
  });
});

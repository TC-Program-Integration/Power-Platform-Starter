import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

interface PackageModule {
  mergePackageJson: (project: string, source: string, lists: Record<string, string[]>) => string[];
  publishedRange: (sourceDir: string, name: string, value: unknown) => unknown;
  dropPackageSources: (projectDir: string, sourceDir: string, dryRun?: boolean) => string[];
}

/** The kit tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
const load = async () =>
  (await import(/* @vite-ignore */ pathToFileURL(path.resolve("tools/kit/package.mjs")).href)) as PackageModule;

let root: string;
const put = (relative: string, value: unknown) => {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), JSON.stringify(value));
};
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "kit-package-test-"));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("the kit package in a project's package.json", () => {
  it("gives a project the published version of a workspace package, not workspace:*", async () => {
    const { mergePackageJson } = await load();
    put("app/package.json", { name: "app" });
    put("kit/package.json", { name: "kit", dependencies: { "@org/power-kit": "workspace:*", react: "^19" } });
    put("kit/packages/power-kit/package.json", { name: "@org/power-kit", version: "2.2.0" });
    const lists = { dependencies: ["@org/power-kit", "react"] };
    expect(mergePackageJson(path.join(root, "app"), path.join(root, "kit"), lists)).toEqual([
      "dependencies.@org/power-kit added",
      "dependencies.react added",
    ]);
    const written = JSON.parse(fs.readFileSync(path.join(root, "app", "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(written.dependencies).toEqual({ "@org/power-kit": "^2.2.0", react: "^19" });
  });

  it("removes the package sources a project copied from the starter, never the starter's own", async () => {
    const { dropPackageSources } = await load();
    put("kit/packages/power-kit/package.json", { name: "@org/power-kit" });
    put("app/packages/power-kit/package.json", { name: "@org/power-kit" });
    put("app/packages/mine/package.json", { name: "mine" });
    const app = path.join(root, "app");
    expect(dropPackageSources(app, path.join(root, "kit"), true)).toEqual(["packages/power-kit"]);
    expect(fs.existsSync(path.join(app, "packages", "power-kit"))).toBe(true);
    expect(dropPackageSources(app, path.join(root, "kit"))).toEqual(["packages/power-kit"]);
    expect(fs.readdirSync(path.join(app, "packages"))).toEqual(["mine"]);
    const kit = path.join(root, "kit");
    expect(dropPackageSources(kit, kit)).toEqual([]);
    expect(fs.existsSync(path.join(kit, "packages", "power-kit"))).toBe(true);
  });

  it("removes the starter's package tests a project copied (in any version), but not its own nor a kit file", async () => {
    const { dropPackageSources } = await load();
    put("kit/kit.json", { include: ["test/unit/ui/showcase.test.tsx"] });
    for (const side of ["kit", "app"]) {
      put(`${side}/test/unit/ui/modal.test.tsx`, { same: true });
      put(`${side}/test/unit/ui/showcase.test.tsx`, { same: true });
      put(`${side}/test/unit/core/changed.test.ts`, { side });
    }
    put("app/test/unit/core/mine.test.ts", { mine: true });
    expect(dropPackageSources(path.join(root, "app"), path.join(root, "kit"))).toEqual([
      "test/unit/core/changed.test.ts",
      "test/unit/ui/modal.test.tsx",
    ]);
    const left = (dir: string) => fs.readdirSync(path.join(root, "app", "test", "unit", dir)).sort();
    expect([...left("core"), ...left("ui")]).toEqual(["mine.test.ts", "showcase.test.tsx"]);
  });

  it("leaves other values as they are, and names a workspace package that is missing", async () => {
    const { publishedRange } = await load();
    expect(publishedRange(root, "react", "^19")).toBe("^19");
    expect(publishedRange(root, "react", undefined)).toBeUndefined();
    expect(() => publishedRange(root, "@org/gone", "workspace:*")).toThrow(/@org\/gone/);
  });
});

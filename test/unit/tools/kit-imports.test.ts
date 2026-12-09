import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

interface ImportsModule {
  rewriteKitImports: (projectDir: string, dryRun?: boolean) => string[];
}

/** The kit tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
const load = async () =>
  (await import(/* @vite-ignore */ pathToFileURL(path.resolve("tools/kit/imports.mjs")).href)) as ImportsModule;

let root: string;
const put = (relative: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), text);
};
const read = (relative: string) => fs.readFileSync(path.join(root, relative), "utf8");
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "kit-imports-test-"));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("kit:update rewrites relative imports of the kit folders that moved to the package", () => {
  it("rewrites imports from src/, test/ and schema/ to @core, @ui and @schema-dsl", async () => {
    const { rewriteKitImports } = await load();
    put(
      "src/features/a/page/Panel.tsx",
      'import { entry } from "../../../ui/scheduler/sample";\nimport "../../../ui/tokens.css";\n',
    );
    put(
      "test/unit/a.test.tsx",
      'import { x } from "../../src/core/xrm";\nconst m = await import("../../src/ui/i18n/strings");\n',
    );
    put("schema/index.ts", 'import { table } from "../src/schema-dsl";\n');
    expect(rewriteKitImports(root).sort()).toEqual([
      "schema/index.ts",
      "src/features/a/page/Panel.tsx",
      "test/unit/a.test.tsx",
    ]);
    expect(read("src/features/a/page/Panel.tsx")).toBe(
      'import { entry } from "@ui/scheduler/sample";\nimport "@ui/tokens.css";\n',
    );
    expect(read("test/unit/a.test.tsx")).toBe(
      'import { x } from "@core/xrm";\nconst m = await import("@ui/i18n/strings");\n',
    );
    expect(read("schema/index.ts")).toBe('import { table } from "@schema-dsl";\n');
  });

  it("leaves a path that still finds a project file, other relative imports, and writes nothing on a dry run", async () => {
    const { rewriteKitImports } = await load();
    put("src/ui/mine/Mine.tsx", "export const Mine = 1;\n");
    put("src/features/a/page/Page.tsx", 'import { Mine } from "../../../ui/mine/Mine";\nimport { b } from "../b";\n');
    put("test/unit/b.test.ts", 'import { c } from "../../src/core/gone";\n');
    expect(rewriteKitImports(root, true)).toEqual(["test/unit/b.test.ts"]);
    expect(read("test/unit/b.test.ts")).toBe('import { c } from "../../src/core/gone";\n');
    expect(rewriteKitImports(root)).toEqual(["test/unit/b.test.ts"]);
    expect(read("src/features/a/page/Page.tsx")).toContain('"../../../ui/mine/Mine"');
  });
});

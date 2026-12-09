import path from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

interface RulesModule {
  previousTag: (output: string) => string | null;
  reportsConflict: (output: string) => boolean;
  isKitNew: (fileName: string) => boolean;
  recordProblem: (kit: { files?: Record<string, string>; packageJson?: unknown }) => string | null;
}

/** The release tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
let rules: RulesModule;
beforeAll(async () => {
  rules = (await import(
    /* @vite-ignore */ pathToFileURL(path.resolve("tools/release/upgrade-rules.mjs")).href
  )) as RulesModule;
});

describe("upgrade check: previous release", () => {
  it("is the first tag listed (highest first), trimmed", () => {
    expect(rules.previousTag("v1.6.3\nv1.6.2\nv1.6.1\n")).toBe("v1.6.3");
    expect(rules.previousTag("\r\nv1.6.3\r\nv1.6.2\r\n")).toBe("v1.6.3");
  });

  it("is null when there is no tag", () => {
    expect(rules.previousTag("")).toBeNull();
    expect(rules.previousTag("\n\n")).toBeNull();
  });
});

describe("upgrade check: update output", () => {
  it("reports a conflict in the kit update output", () => {
    expect(rules.reportsConflict("  conflict     docs/x.md (see .kit-new)\n")).toBe(true);
  });

  it("does not report a file whose path contains conflict", () => {
    expect(rules.reportsConflict("  update       src/conflict/a.ts\n")).toBe(false);
  });

  it("does not report push-conflict (the starter-side action)", () => {
    expect(rules.reportsConflict("  push-conflict src/core/a.ts\n")).toBe(false);
  });

  it("reports no conflict for a clean update", () => {
    expect(rules.reportsConflict("  add          src/core/a.ts\n  update       tools/kit.mjs\n")).toBe(false);
  });

  it("recognises a .kit-new file", () => {
    expect(rules.isKitNew("a.ts.kit-new")).toBe(true);
    expect(rules.isKitNew("a.ts")).toBe(false);
  });
});

describe("upgrade check: the recorded kit", () => {
  it("is right when it has files and no packageJson, as a project's kit.json", () => {
    expect(rules.recordProblem({ files: { "src/core/a.ts": "abc" } })).toBeNull();
  });

  it("is wrong without files (the kit was not recorded)", () => {
    expect(rules.recordProblem({})).toMatch(/no "files"/);
  });

  it("is wrong with packageJson (a starter, not a project)", () => {
    expect(rules.recordProblem({ files: {}, packageJson: { scripts: [] } })).toMatch(/packageJson/);
  });
});

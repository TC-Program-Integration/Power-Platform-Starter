import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

type Hashes = Record<string, string | null>;
interface PlanModule {
  plan: (
    base: Hashes,
    local: Hashes,
    next: Hashes,
    exclude?: string[],
    isExcluded?: (exclude: string[], file: string) => boolean,
  ) => { file: string; action: string }[];
}
interface FilesModule {
  hashFile: (file: string) => string | null;
  kitFiles: (root: string, include: string[], exclude?: string[]) => Record<string, string>;
  isExcluded: (exclude: string[], file: string) => boolean;
}
interface PackageModule {
  mergePackageJson: (
    project: string,
    source: string,
    lists: Record<string, string[]>,
    dryRun?: boolean,
    keep?: string[],
    kept?: string[],
  ) => string[];
}

/** The kit tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
const load = async <T>(file: string) => (await import(/* @vite-ignore */ pathToFileURL(path.resolve(file)).href)) as T;

let root: string;
const put = (relative: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), text);
};
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "kit-test-"));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("kit update plan", () => {
  it("updates untouched files, keeps your changes, and flags files both sides changed", async () => {
    const { plan } = await load<PlanModule>("tools/kit/plan.mjs");
    const { isExcluded } = await load<FilesModule>("tools/kit/files.mjs");
    const base = {
      same: "a",
      untouched: "a",
      mine: "a",
      both: "a",
      gone: "a",
      goneMine: "a",
      deleted: "a",
      owned: "a",
    };
    const local = {
      same: "b",
      untouched: "a",
      mine: "x",
      both: "x",
      gone: "a",
      goneMine: "x",
      deleted: null,
      owned: "x",
    };
    const next = { same: "b", untouched: "b", mine: "a", both: "b", deleted: "b", owned: "b", added: "n" };
    const actions = plan(base, local, next, ["owned"], isExcluded);
    expect(Object.fromEntries(actions.map((a) => [a.file, a.action]))).toEqual({
      added: "add",
      both: "conflict",
      deleted: "keep-deleted",
      gone: "remove",
      goneMine: "keep-removed",
      mine: "keep",
      same: "same",
      untouched: "update",
    });
  });

  it("on a first update, a file that differs from the kit is a conflict, not overwritten", async () => {
    const { plan } = await load<PlanModule>("tools/kit/plan.mjs");
    expect(plan({}, { a: "x", b: "k" }, { a: "k", b: "k" })).toEqual([
      { file: "a", action: "conflict" },
      { file: "b", action: "same" },
    ]);
  });
});

describe("kit files", () => {
  it("lists folders and files of the kit, minus exclusions, and hashes CRLF like LF", async () => {
    const { kitFiles, hashFile } = await load<FilesModule>("tools/kit/files.mjs");
    put("src/core/a.ts", "a\r\nb\r\n");
    put("src/core/a.ts.kit-new", "x");
    put("src/core/node_modules/x.js", "x");
    put("tools/mock.json", "{}");
    put("tools/build.mjs", "a\nb\n");
    const files = kitFiles(root, ["src/core/", "tools/", "missing.txt"], ["tools/mock.json"]);
    expect(Object.keys(files)).toEqual(["src/core/a.ts", "tools/build.mjs"]);
    expect(files["src/core/a.ts"]).toBe(hashFile(path.join(root, "tools/build.mjs")));
  });

  it("copies the kit's scripts and packages into package.json, and nothing else", async () => {
    const { mergePackageJson } = await load<PackageModule>("tools/kit/package.mjs");
    put("app/package.json", JSON.stringify({ name: "app", scripts: { test: "old", own: "mine" } }));
    put(
      "kit/package.json",
      JSON.stringify({ name: "kit", scripts: { test: "new", release: "r" }, devDependencies: { x: "^2" } }),
    );
    const lists = { scripts: ["test", "release"], devDependencies: ["x"] };
    const app = path.join(root, "app");
    expect(mergePackageJson(app, path.join(root, "kit"), lists, true)).toHaveLength(3);
    expect(JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8")).scripts.test).toBe("old");
    expect(mergePackageJson(app, path.join(root, "kit"), lists)).toEqual([
      "scripts.test old -> new",
      "scripts.release added",
      "devDependencies.x added",
    ]);
    const written = JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8"));
    expect(written).toEqual({
      name: "app",
      scripts: { test: "new", own: "mine", release: "r" },
      devDependencies: { x: "^2" },
    });
  });

  it("leaves the entries a project lists in packageJsonKeep as they are, and says which", async () => {
    const { mergePackageJson } = await load<PackageModule>("tools/kit/package.mjs");
    put("app/package.json", JSON.stringify({ name: "app", scripts: { check: "mine", test: "old" } }));
    put("kit/package.json", JSON.stringify({ name: "kit", scripts: { check: "kit", test: "new", lint: "l" } }));
    const lists = { scripts: ["check", "test", "lint"] };
    const app = path.join(root, "app");
    const kept: string[] = [];
    expect(mergePackageJson(app, path.join(root, "kit"), lists, false, ["scripts.check"], kept)).toEqual([
      "scripts.test old -> new",
      "scripts.lint added",
    ]);
    expect(kept).toEqual(["scripts.check"]);
    expect(JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8")).scripts.check).toBe("mine");
  });

  it("does not mention a kept entry that already matches the kit", async () => {
    const { mergePackageJson } = await load<PackageModule>("tools/kit/package.mjs");
    put("app/package.json", JSON.stringify({ scripts: { check: "same" } }));
    put("kit/package.json", JSON.stringify({ scripts: { check: "same" } }));
    const kept: string[] = [];
    expect(
      mergePackageJson(
        path.join(root, "app"),
        path.join(root, "kit"),
        { scripts: ["check"] },
        false,
        ["scripts.check"],
        kept,
      ),
    ).toEqual([]);
    expect(kept).toEqual([]);
  });
});

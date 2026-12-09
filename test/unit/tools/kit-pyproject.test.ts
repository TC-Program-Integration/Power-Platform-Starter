import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

interface PyprojectModule {
  setDependency: (text: string, spec: string) => string;
  dropFlowkitSource: (text: string) => string;
  pythonPins: (sourceDir: string, names?: string[]) => Record<string, string>;
  updateFlowkit: (projectDir: string, sourceDir: string, sourceKit: object, dryRun?: boolean) => string[];
}

/** The kit tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
const load = async () =>
  (await import(/* @vite-ignore */ pathToFileURL(path.resolve("tools/kit/pyproject.mjs")).href)) as PyprojectModule;

let root: string;
const put = (relative: string, text = "") => {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), text);
};
const read = (relative: string) => fs.readFileSync(path.join(root, relative), "utf8");
const exists = (relative: string) => fs.existsSync(path.join(root, relative));
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "kit-pyproject-test-"));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("the flowkit pin in a project's pyproject.toml", () => {
  it("adds the pin to an empty list, keeping the comment above it", async () => {
    const { setDependency } = await load();
    const text = '[project]\nname = "app"\n# nothing\ndependencies = []\n\n[tool.black]\nline-length = 120\n';
    expect(setDependency(text, "power-flowkit==2.4.0")).toBe(
      '[project]\nname = "app"\n# nothing\ndependencies = ["power-flowkit==2.4.0"]\n\n[tool.black]\nline-length = 120\n',
    );
  });

  it("replaces the package's own pin and keeps the others, on one line or several", async () => {
    const { setDependency } = await load();
    expect(setDependency('[project]\ndependencies = ["a>=1", "Power_Flowkit==2.3.0"]\n', "power-flowkit==2.4.0")).toBe(
      '[project]\ndependencies = ["a>=1", "power-flowkit==2.4.0"]\n',
    );
    expect(setDependency('[project]\ndependencies = [\n  "a>=1",\n]\n', "power-flowkit==2.4.0")).toBe(
      '[project]\ndependencies = [\n  "a>=1",\n  "power-flowkit==2.4.0",\n]\n',
    );
  });

  it("adds a dependencies list when [project] has none, and ignores the lists of other tables", async () => {
    const { setDependency } = await load();
    const text = '[project]\nname = "app"\n\n[tool.x]\ndependencies = ["other"]\n';
    expect(setDependency(text, "power-flowkit==2.4.0")).toBe(
      '[project]\ndependencies = ["power-flowkit==2.4.0"]\nname = "app"\n\n[tool.x]\ndependencies = ["other"]\n',
    );
  });

  it("drops the uv workspace of a copy of the 2.4.0 starter, keeping the other sources and tables", async () => {
    const { dropFlowkitSource } = await load();
    const workspace = '# The starter only\n[tool.uv.workspace]\nmembers = ["packages/flowkit"]\n\n';
    const text = `[project]\nname = "app"\n\n${workspace}[tool.uv.sources]\npower-flowkit = { workspace = true }\n\n[tool.black]\nx = 1\n`;
    expect(dropFlowkitSource(text)).toBe('[project]\nname = "app"\n\n[tool.black]\nx = 1\n');
    const shared = '[tool.uv.sources]\npower-flowkit = { workspace = true }\nother = { path = "../other" }\n';
    expect(dropFlowkitSource(shared)).toBe('[tool.uv.sources]\nother = { path = "../other" }\n');
  });

  it("takes the starter's own pin, and fails on a package the starter does not pin exactly", async () => {
    const { pythonPins } = await load();
    put("kit/pyproject.toml", '[project]\nname = "kit"\ndependencies = ["power-flowkit == 2.4.0", "loose>=1"]\n');
    expect(pythonPins(path.join(root, "kit"), ["power-flowkit"])).toEqual({ "power-flowkit": "power-flowkit==2.4.0" });
    expect(() => pythonPins(path.join(root, "kit"), ["nope"])).toThrow(/nope/);
    expect(() => pythonPins(path.join(root, "kit"), ["loose"])).toThrow(/loose/);
  });
});

describe("kit:update and a project's copy of flowkit", () => {
  const kit = { include: ["flows/tests/build/"], pyproject: { dependencies: ["power-flowkit"] } };
  beforeEach(() => {
    put("kit/pyproject.toml", '[project]\nname = "kit"\ndependencies = ["power-flowkit==2.4.0"]\n');
    put("app/pyproject.toml", '[project]\nname = "app"\ndependencies = []\n');
    put("app/flows/lib/flowkit/__init__.py");
    put("app/flows/templates/solution.xml");
    put("app/flows/tests/__init__.py");
    put("app/flows/tests/actions/__init__.py");
    put("app/flows/tests/build/__init__.py");
    put("app/flows/tests/build/test_build_all.py");
    put("app/flows/tests/test_my_flow.py", "from lib.flowkit import check\nfrom lib.nsep import x\n");
  });

  it("removes the copy, rewrites the imports and pins the package", async () => {
    const { updateFlowkit } = await load();
    expect(updateFlowkit(path.join(root, "app"), path.join(root, "kit"), kit)).toEqual(["power-flowkit==2.4.0"]);
    expect(exists("app/flows/lib/flowkit")).toBe(false);
    expect(exists("app/flows/templates")).toBe(false);
    expect(exists("app/flows/tests/actions")).toBe(false);
    expect(exists("app/flows/tests/build/test_build_all.py")).toBe(true);
    expect(exists("app/flows/tests/build/__init__.py")).toBe(true);
    expect(read("app/flows/tests/test_my_flow.py")).toBe("from flowkit import check\nfrom lib.nsep import x\n");
    expect(read("app/pyproject.toml")).toContain('dependencies = ["power-flowkit==2.4.0"]');
  });

  it("changes nothing on a dry run, nor in the starter itself", async () => {
    const { updateFlowkit } = await load();
    updateFlowkit(path.join(root, "app"), path.join(root, "kit"), kit, true);
    expect(updateFlowkit(path.join(root, "kit"), path.join(root, "kit"), kit)).toEqual([]);
    expect(exists("app/flows/lib/flowkit/__init__.py")).toBe(true);
    expect(read("app/pyproject.toml")).toContain("dependencies = []");
  });
});

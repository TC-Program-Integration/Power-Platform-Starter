import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

interface Check {
  name: string;
  ok: boolean;
  hint: string;
}
type FileChecks = (root: string, name: string) => Check[];

/** tools/first-feature/checks.mjs is plain JavaScript; load it by URL so TypeScript does not need types for it. */
async function loadChecks(): Promise<FileChecks> {
  const url = pathToFileURL(path.resolve("tools/first-feature/checks.mjs")).href;
  return ((await import(/* @vite-ignore */ url)) as { fileChecks: FileChecks }).fileChecks;
}

const template: Record<string, string> = {
  "config.ts": 'export const C = { target: { table: "task", columns: {} } };\n',
  "logic/rules.ts": "export const a = 1;\nexport const b = 2;\nexport const c = 3;\n",
  "page/fields.ts": "export const fields = { one: 1, two: 2 };\n",
  "page/__Name__Page.tsx": "export const __Name__Page = () => null;\nexport const x = 1;\n",
  "tests/unit.test.tsx": 'it("a", () => {});\nit("b", () => {});\n',
  "tests/e2e.spec.ts": "test('opens', () => {});\ntest('saves', () => {});\n",
};

/** n lines of code the scaffold does not have. */
const code = (n: number) => Array.from({ length: n }, (_, i) => `export const own${i} = ${i};`).join("\n");
const tests = (n: number, prefix = "t") =>
  Array.from({ length: n }, (_, i) => `it("${prefix}${i}", () => {});`).join("\n");

let root: string;
const put = (relative: string, text: string) => {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** A project with the template and a feature "demo". With `own`, the feature is the student's work. */
function project(own: boolean) {
  for (const [file, text] of Object.entries(template)) put(`tools/templates/feature/${file}`, text);
  const btn = own ? ', buttons: { demo: { label: "Demo", table: "contact" } }' : "";
  put("webresources.config.mjs", `export default { prefix: "pidev", features: ["demo"]${btn} };\n`);
  const scaffold = (file: string) => template[file].replaceAll("__Name__", "Demo");
  put(
    "src/features/demo/config.ts",
    own ? 'export const C = { target: { table: "pidev_demo" } };\n' : scaffold("config.ts"),
  );
  put("src/features/demo/schema.ts", "export const schema = {};\n");
  put("src/features/demo/command/index.ts", "export {};\n");
  put("src/features/demo/page/index.tsx", "export {};\n");
  put("src/features/demo/logic/rules.ts", own ? code(10) : scaffold("logic/rules.ts"));
  put("src/features/demo/page/fields.ts", own ? code(10) : scaffold("page/fields.ts"));
  put(
    "src/features/demo/page/DemoPage.tsx",
    own ? `${code(10)}\nexport const DemoPage = () => <CharCounter />;\n` : scaffold("page/__Name__Page.tsx"),
  );
  if (!own) return;
  const mock = JSON.stringify({ tables: { pidev_demo: {} } });
  put("tools/preview/mock-data.json", mock);
  put("test/fixtures/mock-data.json", mock);
  put("test/unit/demo.test.tsx", tests(8));
  put("test/e2e/demo.spec.ts", code(10));
  put("src/features/demo/page/char-counter/CharCounter.tsx", "export const CharCounter = () => null;\n");
  put("test/unit/demo-char-counter.test.tsx", "it('counts', () => {});\n");
  put(
    "flows/callback-alert/flow.py",
    `t = dataverse_trigger("pidev_demo", filter_expression="x")\na = dataverse("GetItem", {"entityName": "contacts"})\nb = dataverse("GetItem", {"entityName": "systemusers"})\nc = send_email("a", "b", "c")\nd = terminate_failed("NoOwnerEmail", "x")\nf = try_catch("A", a, d)\n${code(20)}\n`,
  );
  put("flows/tests/test_callback_alert.py", Array.from({ length: 5 }, (_, i) => `def test_${i}(): pass`).join("\n"));
}

describe("first-feature file checks", () => {
  const failedNames = async () =>
    (await loadChecks())(root, "demo")
      .filter((c) => !c.ok)
      .map((c) => c.name);
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "first-feature-"));
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("reports a missing feature with the command that creates it", async () => {
    const checks = (await loadChecks())(root, "demo");
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({ ok: false });
    expect(checks[0].hint).toContain("pnpm new:feature demo");
  });

  it("does not pass an untouched scaffold", async () => {
    project(false);
    expect(await failedNames()).toEqual(
      expect.arrayContaining([
        "config.ts points at your own table",
        "logic/rules.ts is your own",
        "page/fields.ts is your own",
      ]),
    );
  });

  it("passes a feature that was adapted, tested and given its component", async () => {
    project(true);
    expect(await failedNames()).toEqual([]);
  });

  it("asks for the alert flow and its tests", async () => {
    project(true);
    fs.rmSync(path.join(root, "flows"), { recursive: true });
    expect(await failedNames()).toEqual(
      expect.arrayContaining([
        "flows/callback-alert/flow.py exists",
        "flows/tests/test_callback_alert.py has at least 5 tests",
      ]),
    );
  });

  it("asks for tests beyond the scaffold's", async () => {
    project(true);
    put("test/unit/demo.test.tsx", tests(3));
    expect(await failedNames()).toEqual(["the unit tests cover your rules and your page"]);
  });

  it("counts unit tests across split files and excludes CharCounter tests", async () => {
    project(true);
    put("test/unit/demo.test.tsx", tests(2));
    put("test/unit/demo-char-counter.test.tsx", tests(9, "c"));
    expect(await failedNames()).toEqual(["the unit tests cover your rules and your page"]);
    put("test/unit/demo-rules.test.ts", tests(5, "r"));
    expect(await failedNames()).toEqual([]);
  });

  it("checks the command button and accepts CharCounter in a sibling page file", async () => {
    project(true);
    put("webresources.config.mjs", 'export default { prefix: "pidev", features: ["demo"] };\n');
    put("src/features/demo/page/DemoPage.tsx", code(10));
    put("src/features/demo/page/DemoForm.tsx", "export const DemoForm = () => <CharCounter />;\n");
    expect(await failedNames()).toEqual(["the command button is listed in webresources.config.mjs"]);
  });

  it("ignores flow comments and checks both GetItem reads and NoOwnerEmail", async () => {
    project(true);
    put(
      "flows/callback-alert/flow.py",
      `# dataverse_trigger("pidev_demo", filter_expression="x") GetItem SendEmailV2 NoOwnerEmail try_catch(\n${code(25)}\n`,
    );
    expect(await failedNames()).toEqual(
      expect.arrayContaining([
        "the flow reads the contact and its owner",
        "the flow fails with NoOwnerEmail when the owner has no email",
        "the flow handles failure with try_catch or catch",
      ]),
    );
    put(
      "flows/callback-alert/flow.py",
      `t = dataverse_trigger("pidev_demo", filter_expression="x")\na = dataverse("GetItem", {})\nc = send_email("a","b","c")\nf = try_catch("A",a,{})\n${code(25)}\n`,
    );
    expect(await failedNames()).toEqual([
      "the flow reads the contact and its owner",
      "the flow fails with NoOwnerEmail when the owner has no email",
    ]);
  });
});

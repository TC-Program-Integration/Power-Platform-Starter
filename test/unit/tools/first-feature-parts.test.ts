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
interface ParsedArgs {
  name: string;
  part: "all" | "web" | "flow";
  table: string | null;
}
type FileChecks = (
  root: string,
  name: string,
  options?: { part?: "all" | "web" | "flow"; table?: string | null },
) => Check[];
type ParseArgs = (argv: string[]) => ParsedArgs;

const loadChecks = async (): Promise<FileChecks> =>
  (
    (await import(/* @vite-ignore */ pathToFileURL(path.resolve("tools/first-feature/checks.mjs")).href)) as {
      fileChecks: FileChecks;
    }
  ).fileChecks;

const loadParseArgs = async (): Promise<ParseArgs> =>
  (
    (await import(/* @vite-ignore */ pathToFileURL(path.resolve("tools/first-feature/shared.mjs")).href)) as {
      parseFirstFeatureArgs: ParseArgs;
    }
  ).parseFirstFeatureArgs;

const lines = (n: number) => Array.from({ length: n }, (_, i) => `x${i} = ${i}`).join("\n");
const flowCode = (table: string) =>
  [
    `trigger = dataverse_trigger("${table}", "Added", filter_expression="p eq 2")`,
    'a = dataverse("GetItem", {"entityName": "contacts"})',
    'b = dataverse("GetItem", {"entityName": "systemusers"})',
    'c = send_email("a", "b", "c")',
    'd = terminate_failed("NoOwnerEmail", "missing")',
    'flow = try_catch("Alert", a, d)',
    lines(22),
  ].join("\n");

let root: string;
const put = (relative: string, text: string) => {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

describe("parseFirstFeatureArgs", () => {
  it("parses defaults, --web, --flow, --table and rejects invalid combinations", async () => {
    const parse = await loadParseArgs();
    expect(parse([])).toEqual({ name: "callback-request", part: "all", table: null });
    expect(parse(["--", "site-visit", "--web"])).toEqual({ name: "site-visit", part: "web", table: null });
    expect(parse(["--flow", "--table", "custom_cb"])).toEqual({
      name: "callback-request",
      part: "flow",
      table: "custom_cb",
    });
    expect(() => parse(["--web", "--flow"])).toThrow(/either --web or --flow/);
    expect(() => parse(["--table"])).toThrow(/requires a logical table name/);
    expect(() => parse(["--unknown"])).toThrow(/Unknown option/);
  });
});

describe("first-feature independent parts", () => {
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "ff-parts-"));
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("checks --flow without any web feature, resolving prefix from flows/solution.json", async () => {
    put("flows/solution.json", JSON.stringify({ prefix: "acme" }));
    put("flows/callback-alert/flow.py", flowCode("acme_callbackrequest"));
    put("flows/tests/test_callback_alert.py", Array.from({ length: 5 }, (_, i) => `def test_${i}(): pass`).join("\n"));

    const checks = (await loadChecks())(root, "callback-request", { part: "flow" });
    expect(checks.filter((c) => !c.ok)).toEqual([]);
  });

  it("respects --table override and falls back to pidev_callbackrequest without solution.json", async () => {
    put("flows/callback-alert/flow.py", flowCode("pidev_callbackrequest"));
    put("flows/tests/test_callback_alert.py", Array.from({ length: 5 }, (_, i) => `def test_${i}(): pass`).join("\n"));

    const fileChecks = await loadChecks();
    expect(fileChecks(root, "callback-request", { part: "flow" }).filter((c) => !c.ok)).toEqual([]);

    const customFail = fileChecks(root, "callback-request", { part: "flow", table: "custom_req" }).filter((c) => !c.ok);
    expect(customFail.map((c) => c.name)).toEqual(["the flow starts when a row of your table is added"]);
    expect(customFail[0].hint).toContain("custom_req");
  });

  it("checks --web without any flows/ folder", async () => {
    put("tools/templates/feature/config.ts", 'export const C = { target: { table: "task" } };\n');
    put("tools/templates/feature/logic/rules.ts", "export const a = 1;\n");
    put("tools/templates/feature/page/fields.ts", "export const f = 1;\n");
    put("tools/templates/feature/page/__Name__Page.tsx", "export const __Name__Page = () => null;\n");
    put("tools/templates/feature/tests/unit.test.tsx", 'it("a", () => {});\n');
    put("tools/templates/feature/tests/e2e.spec.ts", 'test("a", () => {});\n');
    put(
      "webresources.config.mjs",
      'export default { prefix: "pidev", features: ["demo"], buttons: { demo: { label: "Demo" } } };\n',
    );
    put("src/features/demo/config.ts", 'export const C = { target: { table: "pidev_demo" } };\n');
    put("src/features/demo/schema.ts", "export const schema = {};\n");
    put("src/features/demo/command/index.ts", "export {};\n");
    put("src/features/demo/page/index.tsx", "export {};\n");
    put("src/features/demo/logic/rules.ts", lines(10));
    put("src/features/demo/page/fields.ts", lines(10));
    put("src/features/demo/page/DemoPage.tsx", `${lines(10)}\nexport const DemoPage = () => <CharCounter />;\n`);
    put("src/features/demo/page/char-counter/CharCounter.tsx", "export const CharCounter = () => null;\n");
    const mock = JSON.stringify({ tables: { pidev_demo: {} } });
    put("tools/preview/mock-data.json", mock);
    put("test/fixtures/mock-data.json", mock);
    put("test/unit/demo.test.tsx", Array.from({ length: 6 }, (_, i) => `it("t${i}", () => {});`).join("\n"));
    put("test/unit/demo-char-counter.test.tsx", 'it("c", () => {});\n');
    put("test/e2e/demo.spec.ts", lines(10));

    const checks = (await loadChecks())(root, "demo", { part: "web" });
    expect(checks.filter((c) => !c.ok)).toEqual([]);
    expect(checks).toHaveLength(14);
  });
});

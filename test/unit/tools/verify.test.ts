import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

interface Deploy {
  webResources: { name: string }[];
  commands: { uniqueName: string; label: string; table: string }[];
}
interface FlowItem {
  name: string;
  workflowId: string;
}
interface Output {
  ok: boolean;
  output: string;
}
interface Verdict {
  kind: string;
  name: string;
  ok: boolean | null;
  detail: string;
}
interface ChecksModule {
  queries: (deploy: Deploy, flows: FlowItem[]) => Record<string, string>;
  verdicts: (deploy: Deploy, flows: FlowItem[], outputs: Record<string, Output>) => Verdict[];
}

/** tools/verify/checks.mjs is plain JavaScript; load it by URL so TypeScript does not need types for it. */
const load = async () =>
  (await import(/* @vite-ignore */ pathToFileURL(path.resolve("tools/verify/checks.mjs")).href)) as ChecksModule;

const deploy: Deploy = {
  webResources: [{ name: "p_/demo/command.js" }, { name: "p_/demo/page.html" }],
  commands: [{ uniqueName: "p_demo_open", label: "Demo", table: "contact" }],
};
const flows = [
  { name: "Nightly sync", workflowId: "11111111-1111-1111-1111-111111111111" },
  { name: "Reminder", workflowId: "22222222-2222-2222-2222-222222222222" },
  { name: "Gone", workflowId: "33333333-3333-3333-3333-333333333333" },
];

describe("dv:verify", () => {
  it("asks only for the listed names and ids, and skips empty lists", async () => {
    const { queries } = await load();
    const all = queries(deploy, flows);
    expect(Object.keys(all)).toEqual(["webResources", "commands", "flows"]);
    expect(all.webResources).toContain("<value>p_/demo/page.html</value>");
    expect(all.flows).toContain('<condition attribute="category" operator="eq" value="5" />');
    expect(Object.keys(queries({ webResources: deploy.webResources, commands: [] }, []))).toEqual(["webResources"]);
  });

  it("reports what is missing, what is off and what could not be checked", async () => {
    const { verdicts } = await load();
    const outputs = {
      webResources: { ok: true, output: "name\np_/demo/command.js" },
      commands: { ok: false, output: "Error: no access" },
      flows: {
        ok: true,
        output: [
          "workflowid                            name           statecode",
          "11111111-1111-1111-1111-111111111111  Nightly sync   Activated",
          "44444444-4444-4444-4444-444444444444  Reminder       Draft",
        ].join("\n"),
      },
    };
    expect(verdicts(deploy, flows, outputs).map((v) => [v.name, v.ok, v.detail])).toEqual([
      ["p_/demo/command.js", true, "exists"],
      ["p_/demo/page.html", false, "missing: upload it"],
      ["Demo (contact)", null, "could not check (query failed)"],
      ["Nightly sync", true, "exists, on"],
      ["Reminder", false, "exists but is off"],
      ["Gone", false, "missing: import the solution once"],
    ]);
  });

  it("finds rows whose columns pac padded to one space", async () => {
    const { verdicts } = await load();
    const outputs = {
      flows: {
        ok: true,
        output: [
          "workflowid                           name         statecode",
          "11111111-1111-1111-1111-111111111111 Nightly sync Activated",
        ].join("\n"),
      },
    };
    expect(verdicts({ webResources: [], commands: [] }, flows.slice(0, 1), outputs)).toEqual([
      { kind: "Flow", name: "Nightly sync", ok: true, detail: "exists, on" },
    ]);
  });

  it("supports verifying flows alone when web resources and commands are empty", async () => {
    const { queries, verdicts } = await load();
    const emptyDeploy = { webResources: [], commands: [] };
    expect(Object.keys(queries(emptyDeploy, flows))).toEqual(["flows"]);
    const outputs = {
      flows: { ok: true, output: "11111111-1111-1111-1111-111111111111  Nightly sync   Activated" },
    };
    expect(verdicts(emptyDeploy, flows.slice(0, 1), outputs)).toEqual([
      { kind: "Flow", name: "Nightly sync", ok: true, detail: "exists, on" },
    ]);
  });
});

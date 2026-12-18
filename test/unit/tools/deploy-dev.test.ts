import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Command, config, fullProject, load, makeRoot } from "../../helpers/deployFixture";

interface Options {
  only: string[] | null;
  yes: boolean;
  dryRun: boolean;
  allowBranch: boolean;
  help: boolean;
}
interface Step {
  name: string;
  commands: Command[];
}
interface ArgsModule {
  parseArgs: (argv: string[]) => Options;
}
interface PlanModule {
  configuredSteps: (root: string, config: Record<string, unknown>) => string[];
  planSteps: (input: { config: Record<string, unknown>; steps: string[]; cli: string; connection: string }) => Step[];
  verifyPlan: (ran: string[]) => Step | null;
}
interface TagModule {
  deployTagName: (now?: Date) => string;
}

let root: string;
beforeEach(() => {
  root = makeRoot();
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("deploy:dev arguments", () => {
  it("reads --only, --yes, --dry-run and --allow-branch, and keeps the steps in run order", async () => {
    const { parseArgs } = await load<ArgsModule>("tools/deploy/args.mjs");
    expect(parseArgs(["--only", "flows,schema", "--yes", "--dry-run", "--allow-branch"])).toEqual({
      only: ["schema", "flows"],
      yes: true,
      dryRun: true,
      allowBranch: true,
      help: false,
    });
  });

  it("takes --only=, -y and --help, and defaults to every configured step", async () => {
    const { parseArgs } = await load<ArgsModule>("tools/deploy/args.mjs");
    expect(parseArgs(["--only=webresources", "-y"])).toMatchObject({ only: ["webresources"], yes: true });
    expect(parseArgs(["--help"]).help).toBe(true);
    // PowerShell passes "--only a,b" as one argument with spaces
    expect(parseArgs(["--only", "function flows"]).only).toEqual(["flows", "function"]);
    expect(parseArgs([])).toEqual({ only: null, yes: false, dryRun: false, allowBranch: false, help: false });
  });

  it("refuses an unknown step and an unknown option", async () => {
    const { parseArgs } = await load<ArgsModule>("tools/deploy/args.mjs");
    expect(() => parseArgs(["--only", "nope"])).toThrow(/Unknown step/);
    expect(() => parseArgs(["--force"])).toThrow(/Unknown option/);
    expect(() => parseArgs(["--only"])).toThrow(/needs a value/);
  });
});

describe("deploy:dev step plan", () => {
  it("runs the function step only when it is configured, and keeps the order", async () => {
    fullProject(root);
    const { configuredSteps } = await load<PlanModule>("tools/deploy/plan.mjs");
    expect(configuredSteps(root, config)).toEqual(["schema", "flows", "webresources", "buttons", "function"]);
    expect(configuredSteps(root, { solution: "MySol" })).toEqual(["schema", "flows", "webresources"]);
    expect(configuredSteps(root, { solution: "MySol", app: "x" })).toEqual([
      "schema",
      "flows",
      "webresources",
      "buttons",
    ]);
  });

  it("builds once, before the first step that needs the build output", async () => {
    const { planSteps } = await load<PlanModule>("tools/deploy/plan.mjs");
    const plan = planSteps({
      config: { solution: "MySol", app: "my_app" },
      steps: ["webresources", "buttons"],
      cli: "xtb",
      connection: "c",
    });
    const labels = plan.flatMap((step) => step.commands.map((command) => command.label));
    expect(labels.filter((label) => label === "build")).toHaveLength(1);
    expect(plan[0]?.commands[0]?.label).toBe("build");
  });

  it("zips the function app and deploys the zip with az, after the function is built", async () => {
    const { planSteps } = await load<PlanModule>("tools/deploy/plan.mjs");
    const plan = planSteps({ config, steps: ["function"], cli: "xtb", connection: "c" });
    expect(plan[0]?.commands.map((command) => command.kind)).toEqual(["process", "zip", "process"]);
    expect(plan[0]?.commands[2]?.file).toBe("az");
    expect(plan[0]?.commands[2]?.args).toContain("config-zip");
  });

  it("names a verify step for dv:verify, and --flows when flows ran", async () => {
    const { verifyPlan } = await load<PlanModule>("tools/deploy/plan.mjs");
    expect(verifyPlan(["function"])).toBeNull();
    expect(verifyPlan(["flows"])?.commands.map((command) => command.args)).toEqual([
      ["tools/dv-verify.mjs", "--flows"],
    ]);
    expect(verifyPlan(["schema", "flows"])?.commands.map((command) => command.args)).toEqual([
      ["tools/dv-verify.mjs"],
      ["tools/dv-verify.mjs", "--flows"],
    ]);
  });
});

describe("deploy:dev tag name", () => {
  it("is deployed/dev/yyyy-mm-dd-HHMM in local time", async () => {
    const { deployTagName } = await load<TagModule>("tools/deploy/tag.mjs");
    expect(deployTagName(new Date(2026, 0, 3, 7, 8))).toBe("deployed/dev/2026-01-03-0708");
  });
});

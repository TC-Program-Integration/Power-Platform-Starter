import fs from "node:fs";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Command, fullProject, gitStub, load, makeRoot, sink, who } from "../../helpers/deployFixture";

interface DeployModule {
  deployDev: (argv: string[], deps?: Record<string, unknown>) => Promise<number>;
}
interface RunModule {
  describeCommand: (command: Command) => string;
}

let root: string;
beforeEach(() => {
  root = makeRoot();
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("deploy:dev safety", () => {
  it("refuses a dirty tree, even with --allow-branch", async () => {
    fullProject(root);
    const { deployDev } = await load<DeployModule>("tools/deploy-dev.mjs");
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const code = await deployDev(["--yes", "--allow-branch"], {
      root,
      who,
      git: gitStub("main", " M src/app.ts\n"),
      log: () => undefined,
      execute: () => ({ ok: true, message: "" }),
    });
    expect(code).toBe(1);
    expect(error.mock.calls.flat().join("\n")).toMatch(/uncommitted changes/);
  });

  it("refuses a branch other than main, unless --allow-branch", async () => {
    fullProject(root);
    const { deployDev } = await load<DeployModule>("tools/deploy-dev.mjs");
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const refused = await deployDev(["--yes"], { root, who, git: gitStub("feature/x"), log: () => undefined });
    expect(refused).toBe(1);
    expect(error.mock.calls.flat().join("\n")).toMatch(/"feature\/x", not main/);
  });

  it("reports the refusals in a dry run and still prints the commands", async () => {
    fullProject(root);
    const { deployDev } = await load<DeployModule>("tools/deploy-dev.mjs");
    const lines: string[] = [];
    const code = await deployDev(["--dry-run"], {
      root,
      who,
      git: gitStub("main", " M a.ts\n"),
      log: (line: string) => lines.push(line),
    });
    expect(code).toBe(0);
    expect(lines.join("\n")).toMatch(/Would be refused/);
  });
});

describe("deploy:dev dry run", () => {
  it("prints the target org, the steps and the exact command lines", async () => {
    fullProject(root);
    const { deployDev } = await load<DeployModule>("tools/deploy-dev.mjs");
    const lines: string[] = [];
    const code = await deployDev(["--dry-run"], {
      root,
      who,
      git: gitStub("main"),
      now: new Date(2026, 11, 17, 14, 35),
      log: (line: string) => lines.push(line),
    });
    expect(code).toBe(0);
    const text = lines.join("\n");
    expect(text).toContain("pac org https://org.example.crm.dynamics.com");
    expect(text).toContain("Branch:     main@abc1234");
    expect(text).toContain("would run: node tools/build.mjs");
    expect(text).toContain(
      "would run: C:/xtb/XrmToolBox.Cli.exe run schema-as-code push --repo . --solution MySol -c dev-conn --env-type dev --yes",
    );
    expect(text).toContain(
      "would run: C:/xtb/XrmToolBox.Cli.exe run flows-as-code push --folder flows --solution MySol -c dev-conn --env-type dev --yes",
    );
    expect(text).toContain(
      "would run: C:/xtb/XrmToolBox.Cli.exe run webresources-manager push --links webresources.links.xml --solution MySol -c dev-conn --env-type dev --yes",
    );
    expect(text).toContain(
      "would run: C:/xtb/XrmToolBox.Cli.exe run command-buttons publish --repo . --app my_app --solution MySol -c dev-conn --env-type dev --yes",
    );
    expect(text).toContain("would run: pnpm -s run build  (in function)");
    expect(text).toContain(
      "would run: az functionapp deployment source config-zip -g rg -n fn --src tools/.out/deploy-function.zip",
    );
    expect(text).toContain("would run: node tools/dv-verify.mjs --flows");
    expect(text).toContain("Would tag: deployed/dev/2026-12-17-1435 (local only)");
  });

  it("quotes a path with spaces when it describes a command", async () => {
    const { describeCommand } = await load<RunModule>("tools/deploy/run.mjs");
    expect(
      describeCommand({
        kind: "process",
        label: "x",
        file: "C:/Program Files/xtb.exe",
        args: ["run", "a b"],
        dir: ".",
      }),
    ).toBe('"C:/Program Files/xtb.exe" run "a b"');
  });
});

describe("deploy:dev real run", () => {
  it("stops at the first failing step and names it", async () => {
    fullProject(root);
    const { deployDev } = await load<DeployModule>("tools/deploy-dev.mjs");
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const executed: string[] = [];
    const code = await deployDev(["--yes", "--only", "schema,webresources"], {
      root,
      who,
      git: gitStub("main"),
      log: () => undefined,
      execute: (command: Command) => {
        executed.push(command.label);
        return { ok: false, message: "exited with code 3" };
      },
    });
    expect(code).toBe(1);
    expect(executed).toEqual(["build"]);
    expect(error.mock.calls.flat().join("\n")).toMatch(/Deploy stopped at step "schema": node tools\/build.mjs/);
  });

  it("tags the commit as deployed/dev/<date-time> after the steps and the check pass", async () => {
    fullProject(root);
    const { deployDev } = await load<DeployModule>("tools/deploy-dev.mjs");
    const gitCalls: string[][] = [];
    const executed: string[] = [];
    const code = await deployDev(["--yes", "--only", "webresources", "--allow-branch"], {
      root,
      who,
      git: gitStub("feature/x", "", gitCalls),
      now: new Date(2026, 11, 17, 9, 5),
      log: () => undefined,
      execute: (command: Command) => {
        executed.push(command.label);
        return { ok: true, message: "" };
      },
    });
    expect(code).toBe(0);
    expect(executed).toEqual(["build", "xtb", "dv:verify"]);
    expect(gitCalls).toContainEqual(["tag", "deployed/dev/2026-12-17-0905"]);
  });

  it("does nothing when the question is answered no", async () => {
    fullProject(root);
    const { deployDev } = await load<DeployModule>("tools/deploy-dev.mjs");
    const executed: string[] = [];
    const code = await deployDev(["--only", "webresources"], {
      root,
      who,
      git: gitStub("main"),
      input: Readable.from(["n\n"]),
      output: sink(),
      log: () => undefined,
      execute: (command: Command) => {
        executed.push(command.label);
        return { ok: true, message: "" };
      },
    });
    expect(code).toBe(0);
    expect(executed).toEqual([]);
  });
});

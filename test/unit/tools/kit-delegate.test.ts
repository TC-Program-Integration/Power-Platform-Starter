// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

interface DelegateModule {
  runStarterUpdater: (
    source: string,
    project: string,
    args: string[],
    env?: Record<string, string | undefined>,
  ) => number | undefined;
}

/** The kit tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
const load = async <T>(file: string) => (await import(/* @vite-ignore */ pathToFileURL(path.resolve(file)).href)) as T;

let root: string;
const put = (relative: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), text);
};
/** A starter updater that records what it was run with, then exits with 3. */
const recorder = [
  'import fs from "node:fs";',
  'fs.writeFileSync("ran.json", JSON.stringify({ project: process.env.KIT_PROJECT, args: process.argv.slice(2) }));',
  "process.exit(3);",
].join("\n");

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "kit-delegate-test-"));
  for (const side of ["app", "kit"]) {
    put(`${side}/tools/kit.mjs`, "same\r\n");
    put(`${side}/tools/kit/plan.mjs`, "same\n");
  }
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("kit update: the starter's updater", () => {
  it("is not needed when the project's updater is the same (line endings aside)", async () => {
    const { runStarterUpdater } = await load<DelegateModule>("tools/kit/delegate.mjs");
    put("kit/tools/kit.mjs", "same\n");
    expect(runStarterUpdater(path.join(root, "kit"), path.join(root, "app"), ["update"], {})).toBeUndefined();
  });

  it("runs on the project when it differs, and never hands off twice", async () => {
    const { runStarterUpdater } = await load<DelegateModule>("tools/kit/delegate.mjs");
    const app = path.join(root, "app");
    put("kit/tools/kit.mjs", recorder);
    put("kit/tools/kit/menu.mjs", "new\n");
    const kit = path.join(root, "kit");
    expect(runStarterUpdater(kit, app, ["update", kit, "--dry-run"], { PATH: process.env.PATH })).toBe(3);
    expect(JSON.parse(fs.readFileSync(path.join(app, "ran.json"), "utf8"))).toEqual({
      project: app,
      args: ["update", kit, "--dry-run"],
    });
    expect(runStarterUpdater(kit, app, ["update"], { KIT_PROJECT: app })).toBeUndefined();
  });
});

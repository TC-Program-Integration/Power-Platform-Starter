// @vitest-environment node
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

/**
 * pnpm schema:init and pnpm schema:build, run as real processes in a temporary project (esbuild
 * and data: imports are unreliable inside vitest's vmThreads). The project lives under
 * node_modules/.cache so TypeScript and @types/xrm are found by walking up.
 */
const root = path.resolve(".");
const projects: string[] = [];

/** The starter's placeholder publisher, which test/fixtures/schema/minimal.json was built with: never the project's own. */
const solution = {
  uniqueName: "MyProjectFlows",
  displayName: "My project flows",
  publisher: "MyPublisher",
  publisherDisplayName: "My publisher",
  prefix: "pidev",
  optionPrefix: 10000,
  version: "1.0.0.0",
};

/** A temporary project with the kit's src/, tools/, configs and package, and a fixed flows/solution.json. */
function makeProject(): string {
  const dir = path.join(root, "node_modules", ".cache", "schema-test", randomUUID());
  projects.push(dir);
  fs.mkdirSync(path.join(dir, "flows"), { recursive: true });
  for (const name of ["src", "tools"]) fs.cpSync(path.join(root, name), path.join(dir, name), { recursive: true });
  for (const name of ["tsconfig.json", "package.json", "webresources.config.d.mts"])
    fs.copyFileSync(path.join(root, name), path.join(dir, name));
  fs.writeFileSync(path.join(dir, "flows", "solution.json"), JSON.stringify(solution));
  // The kit package where tsconfig.json's paths look for it: a link to the one installed here
  const kit = path.join(dir, "node_modules", "@tc-program-integration", "power-kit");
  fs.mkdirSync(path.dirname(kit), { recursive: true });
  fs.symlinkSync(
    fs.realpathSync(path.join(root, "node_modules", "@tc-program-integration", "power-kit")),
    kit,
    "junction",
  );
  return dir;
}

/** Runs a kit tool in a project; returns its exit code and output. */
function run(dir: string, tool: string, args: string[] = []): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, [path.join(dir, "tools", tool), ...args], {
      cwd: dir,
      encoding: "utf8",
      stdio: "pipe",
    });
    return { code: 0, out };
  } catch (error) {
    const e = error as { status: number; stdout: string; stderr: string };
    return { code: e.status, out: `${e.stdout}${e.stderr}` };
  }
}

/** A dist/schema.json without generatedBy, which names the kit version. Compared as JSON: the fixture is Prettier-formatted. */
const withoutVersion = (text: string): unknown => ({ ...(JSON.parse(text) as object), generatedBy: undefined });

// Windows (antivirus, indexer) can hold files briefly: retry, and allow more than the default 10 s
afterAll(async () => {
  await Promise.all(
    projects.map((dir) => fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })),
  );
}, 60_000);

describe("pnpm schema:init and schema:build", () => {
  it("builds the template into exactly test/fixtures/schema/minimal.json", () => {
    const dir = makeProject();
    expect(run(dir, "schema-init.mjs", ["--key", "demo", "--id", "11111111-2222-4333-8444-555555555555"]).code).toBe(0);
    const built = run(dir, "schema-build.mjs", ["--no-type-check"]);
    expect(built.out).toContain("Wrote");
    expect(built.code).toBe(0);
    const written = fs.readFileSync(path.join(dir, "dist", "schema.json"), "utf8");
    expect(withoutVersion(written)).toEqual(
      withoutVersion(fs.readFileSync(path.join(root, "test/fixtures/schema/minimal.json"), "utf8")),
    );
    expect(run(dir, "schema-init.mjs").out).toContain("already exists");
  }, 120_000);

  it("does nothing, successfully, in a project without schema/", () => {
    const dir = makeProject();
    expect(run(dir, "schema-build.mjs", ["--no-type-check"])).toEqual({ code: 0, out: "" });
    expect(fs.existsSync(path.join(dir, "dist", "schema.json"))).toBe(false);
  }, 60_000);

  it("stops on errors and writes nothing", () => {
    const dir = makeProject();
    run(dir, "schema-init.mjs", ["--key", "demo"]);
    const file = path.join(dir, "schema", "callback-request.ts");
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("maxLength: 50", "maxLength: 0"));
    const result = run(dir, "schema-build.mjs", ["--no-type-check"]);
    expect(result.code).toBe(1);
    expect(result.out).toContain("error tables.pidev_callbackrequest.columns.pidev_phone.maxLength");
    expect(fs.existsSync(path.join(dir, "dist", "schema.json"))).toBe(false);
  }, 60_000);

  it("refuses a schema that doesn't type-check", () => {
    const dir = makeProject();
    run(dir, "schema-init.mjs", ["--key", "demo"]);
    fs.appendFileSync(path.join(dir, "schema", "index.ts"), '\nexport const broken: number = "text";\n');
    const result = run(dir, "schema-build.mjs");
    expect(result.code).toBe(1);
    expect(result.out).toContain("doesn't type-check");
  }, 120_000);

  it("keeps the builders' checks out of a web resource that imports one table", () => {
    const dir = makeProject();
    run(dir, "schema-init.mjs", ["--key", "demo"]);
    fs.writeFileSync(
      path.join(dir, "probe.ts"),
      'import { CallbackRequest } from "@schema";\nconsole.log(CallbackRequest.entitySetName);\n',
    );
    // esbuild's JS API in a child process: bin/esbuild is a JS shim on Windows but the native binary on Linux
    const esbuild = path.join(root, "node_modules", "esbuild", "lib", "main.js");
    const options = {
      entryPoints: ["probe.ts"],
      bundle: true,
      format: "iife",
      write: false,
      alias: { "@schema": "./schema", "@schema-dsl": "./node_modules/@tc-program-integration/power-kit/schema-dsl" },
    };
    const script = `process.stdout.write(require(${JSON.stringify(esbuild)}).buildSync(${JSON.stringify(options)}).outputFiles[0].text)`;
    const out = execFileSync(process.execPath, ["-e", script], { cwd: dir, encoding: "utf8" });
    expect(out).toContain("pidev_CallbackRequest");
    for (const name of ["checkProject", "checkNames", "serialize", "checkAutonumber"]) expect(out).not.toContain(name);
  }, 60_000);
});

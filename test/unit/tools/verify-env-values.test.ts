import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

interface Verdict {
  kind: string;
  name: string;
  ok: boolean | string | null;
  detail: string;
}
interface EnvModule {
  envQuery: (scope: { prefix?: string; solution?: string }) => string;
  envVerdicts: (output: string) => Verdict[];
  envSummary: (count: number) => string | null;
}
interface ChecksModule {
  verdicts: (
    deploy: { webResources: unknown[]; commands: unknown[] },
    flows: unknown[],
    outputs: Record<string, { ok: boolean; output: string }>,
  ) => Verdict[];
}

/** The tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
const load = async <T>(file: string) => (await import(/* @vite-ignore */ pathToFileURL(path.resolve(file)).href)) as T;

const GUID = "1f0c2b3e-1111-4222-8333-444455556666";
/** Pac's text table: a header, one row with a value, one without, one with a long default. */
const output = [
  "schemaname                 defaultvalue                 environmentvariablevalueid",
  `pidev_NotifyEmail          dev@example.org              ${GUID}`,
  "pidev_ApiBase              https://dev.example.org/api/v1",
  `pidev_Long                 ${"a".repeat(80)}`,
].join("\n");

describe("environment variable check", () => {
  it("asks for the project's definitions by prefix, or by solution when there is no prefix", async () => {
    const { envQuery } = await load<EnvModule>("tools/verify/env-values.mjs");
    const byPrefix = envQuery({ prefix: "pidev" });
    expect(byPrefix).toContain('operator="begins-with" value="pidev_"');
    expect(byPrefix).toContain('link-type="outer"');
    expect(envQuery({ solution: "MyProjectFlows" })).toContain(
      '<condition attribute="uniquename" operator="eq" value="MyProjectFlows" />',
    );
  });

  it("warns for a definition with no value and not for one with a value", async () => {
    const { envVerdicts } = await load<EnvModule>("tools/verify/env-values.mjs");
    const verdicts = envVerdicts(output);
    expect(verdicts.map((v) => v.name)).toEqual(["pidev_ApiBase", "pidev_Long"]);
    expect(verdicts[0]).toEqual({
      kind: "warning",
      name: "pidev_ApiBase",
      ok: "warn",
      detail: "runs on its default value: https://dev.example.org/api/v1",
    });
  });

  it("shortens a long default value to 60 characters", async () => {
    const { envVerdicts } = await load<EnvModule>("tools/verify/env-values.mjs");
    const [, long] = envVerdicts(output);
    const shown = long.detail.replace("runs on its default value: ", "");
    expect(shown).toHaveLength(60);
    expect(shown.endsWith("...")).toBe(true);
  });

  it("gives one summary line, and none when nothing relies on a default", async () => {
    const { envSummary } = await load<EnvModule>("tools/verify/env-values.mjs");
    expect(envSummary(2)).toBe(
      "2 environment variable(s) rely on their default: set a current value in each target environment (release checklist)",
    );
    expect(envSummary(0)).toBeNull();
  });

  it("adds the warnings to the verdicts without making them failures", async () => {
    const { verdicts } = await load<ChecksModule>("tools/verify/checks.mjs");
    const deploy = { webResources: [], commands: [] };
    const results = verdicts(deploy, [], { envValues: { ok: true, output } });
    expect(results.map((r) => [r.kind, r.ok])).toEqual([
      ["warning", "warn"],
      ["warning", "warn"],
    ]);
    const failed = verdicts(deploy, [], { envValues: { ok: false, output: "Error: no access" } });
    expect(failed).toEqual([
      { kind: "warning", name: "Environment variables", ok: null, detail: "could not check (query failed)" },
    ]);
  });
});

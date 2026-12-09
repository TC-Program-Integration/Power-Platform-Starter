import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

type Rows = Record<string, string>[] | null;
interface Project {
  prefix: string;
  solution: string;
  roles: string[];
}
interface AccessModule {
  queries: (email: string | undefined, project: Project) => Record<string, string>;
  verdicts: (
    results: Record<string, Rows>,
    project: Project,
  ) => { check: string; ok: boolean | null; detail: string }[];
}

/** tools/access/checks.mjs is plain JavaScript; load it by URL so TypeScript does not need types for it. */
const load = async () =>
  (await import(/* @vite-ignore */ pathToFileURL(path.resolve("tools/access/checks.mjs")).href)) as AccessModule;

const project = { prefix: "pidev", solution: "MyFlows", roles: ["System Customizer", "Basic User"] };

describe("dv:access", () => {
  it("looks up the signed-in user, or another one by email", async () => {
    const { queries } = await load();
    expect(queries(undefined, project).user).toContain('operator="eq-userid"');
    const other = queries("a&b@example.com", project);
    expect(other.roles).toContain('value="a&amp;b@example.com"');
    expect(other.publisher).toContain('value="pidev"');
  });

  it("finds roles given directly or through a team, and says what is missing", async () => {
    const { verdicts } = await load();
    const results = {
      user: [{ fullname: "Dana", isdisabled: "No", businessunitid: "Head Office" }],
      roles: [{ name: "Basic User" }],
      teamRoles: [{ name: "System Customizer" }],
      teams: [],
      publisher: [],
      solution: null,
    };
    expect(verdicts(results, project).map((v) => [v.check, v.ok, v.detail])).toEqual([
      ["User", true, "Dana, business unit Head Office"],
      ["Role: System Customizer", true, "through a team"],
      ["Role: Basic User", true, "directly"],
      ["Teams", true, "none"],
      ["Publisher (prefix pidev)", false, "missing: create it once"],
      ["Solution MyFlows", null, "could not read"],
    ]);
  });

  it("reports a disabled or unknown user", async () => {
    const { verdicts } = await load();
    const base = { roles: [], teamRoles: [], teams: [], publisher: [], solution: [] };
    expect(verdicts({ ...base, user: [{ fullname: "Old", isdisabled: "Yes" }] }, project)[0]?.detail).toBe(
      "Old is disabled",
    );
    expect(verdicts({ ...base, user: [] }, project)[0]?.ok).toBe(false);
  });
});

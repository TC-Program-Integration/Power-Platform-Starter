import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guards the rule of flowkit (the Python package power-flowkit, imported as flowkit): it is changed only in its own
 * repository (github.com/TC-Program-Integration/power-flowkit), published to PyPI, then pinned by kit:update. A project
 * (and the starter) never keeps its own copy or installs it from anywhere but PyPI
 * (https://tc-program-integration.github.io/docs/internal/guide/7-maintain/change-the-power-kit/).
 */
const read = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");
const pyproject = read("pyproject.toml");

/** The [project] dependencies of pyproject.toml, as written. */
const dependencies = [
  ...(/^\[project\][\s\S]*?^dependencies\s*=\s*\[([\s\S]*?)\]/m.exec(pyproject)?.[1] ?? "").matchAll(/"([^"]*)"/g),
].map(([, spec]) => spec);

/** The Python files under a folder (none when it is missing), skipping built and cache folders. */
function pythonFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ["out", "__pycache__"].includes(entry.name) ? [] : pythonFiles(full);
    return entry.name.endsWith(".py") ? [full] : [];
  });
}

describe.skipIf(!pyproject)("flowkit is changed in the starter only", () => {
  it("keeps no copy of flowkit or its templates in flows/", () => {
    const copies = ["flows/lib/flowkit", "flows/templates"].filter((dir) => fs.existsSync(dir));
    expect(copies, "add it to the power-flowkit repository, publish, then pnpm kit:update").toEqual([]);
  });

  it("imports it as flowkit, not lib.flowkit", () => {
    const offenders = pythonFiles("flows").filter((file) => /\blib\.flowkit\b/.test(read(file)));
    expect(offenders.map((file) => path.relative(".", file))).toEqual([]);
  });

  it("installs power-flowkit from PyPI, at an exact published version", () => {
    const pin = dependencies.find((spec) => /^power[-_.]flowkit\b/i.test(spec));
    expect(pin, "power-flowkit is missing from [project] dependencies: run pnpm kit:update").toBeDefined();
    expect(pin, "power-flowkit==x.y.z, not a path, URL or range").toMatch(/^power-flowkit==\d+\.\d+\.\d+$/);
  });

  it("takes it from no other source", () => {
    const sources = /^\[tool\.uv\.sources\]([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(pyproject)?.[1] ?? "";
    const override = /^\s*power[-_.]flowkit\s*=/im.test(sources);
    expect(override).toBe(false);
  });
});

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guards the file-length rule of the conventions page
 * (https://tc-program-integration.github.io/docs/internal/guide/8-reference/project/conventions/): no source, test, tool or
 * flow file is longer than 175 lines. A long file is hard to read, especially when many functions refer to each
 * other: move parts into modules. Documentation pages (Markdown), data files (JSON), lock files and
 * generated output are not counted.
 */
const MAX_LINES = 175;
// .report and .results are Playwright's reports and traces (git-ignored, written by a failed browser run);
// coverage is a Function's HTML coverage report (git-ignored, written by its test run)
const skipDirs = new Set([
  "node_modules",
  "dist",
  "site",
  ".venv",
  "__pycache__",
  "out",
  ".out",
  ".git",
  ".report",
  ".results",
  "coverage",
]);
const counted = /\.(tsx?|mts|mjs|js|py|css|html|ya?ml|xml|ps1)$/;

/** Generated output that is not hand-written: the lock file and the build's web-resource links files. */
const isGenerated = (name: string) => name === "pnpm-lock.yaml" || name.endsWith(".links.xml");

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (skipDirs.has(entry.name) || entry.name.startsWith(".coverage")) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(full);
    return counted.test(entry.name) && !isGenerated(entry.name) ? [full] : [];
  });
}

describe("file length", () => {
  it(`keeps every file at ${MAX_LINES} lines or fewer`, () => {
    // schema/ and functions/ only exist in projects that define their tables in code or run an Azure Function
    const roots = ["src", "schema", "functions", "test", "tools", "flows", ".github"]
      .map((dir) => path.resolve(dir))
      .filter((dir) => fs.existsSync(dir));
    const rootFiles = fs
      .readdirSync(".")
      .filter((name) => counted.test(name) && !isGenerated(name))
      .map((name) => path.resolve(name));
    const tooLong = [...roots.flatMap(files), ...rootFiles]
      .map((file) => ({ file: path.relative(".", file), lines: fs.readFileSync(file, "utf8").split("\n").length - 1 }))
      .filter(({ lines }) => lines > MAX_LINES)
      .map(({ file, lines }) => `${file}: ${lines} lines`);
    expect(tooLong).toEqual([]);
  }, 60_000); // reads every file: on a busy machine (pnpm check runs all tests at once) 5 s is not enough
});

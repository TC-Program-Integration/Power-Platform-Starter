import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// Reading every file of src is slow on a busy machine (coverage, several workers), so it gets more than 5 seconds.
vi.setConfig({ testTimeout: 30_000 });

/**
 * Guards the rules of the conventions page: markup is JSX, styles are in .css files, and nothing builds DOM by hand
 * or from strings (https://tc-program-integration.github.io/docs/internal/guide/8-reference/project/conventions/).
 */
const srcDir = path.resolve("src");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [full] : [];
  });
}

const rules: { name: string; pattern: RegExp }[] = [
  { name: "document.createElement", pattern: /\bcreateElement\s*\(/ },
  { name: "innerHTML / outerHTML / insertAdjacentHTML", pattern: /\b(innerHTML|outerHTML|insertAdjacentHTML)\b/ },
  { name: "dangerouslySetInnerHTML", pattern: /dangerouslySetInnerHTML/ },
  { name: "an inline style prop (style={...})", pattern: /\bstyle=\{/ },
  { name: "a <style> element or style text", pattern: /<style\b|\.style\.cssText|insertRule/ },
  { name: "HTML tags inside a string", pattern: /[`"'][^`"'\n]*<\/?[a-z][a-z0-9-]*[\s>/][^`"'\n]*[`"']/ },
];

describe("source conventions", () => {
  const files = sourceFiles(srcDir);

  for (const rule of rules) {
    it(`no ${rule.name} in src`, () => {
      const offenders = files.filter((file) =>
        fs
          .readFileSync(file, "utf8")
          .split("\n")
          .some((line) => !/^\s*(\*|\/\/|\/\*)/.test(line) && rule.pattern.test(line)),
      );
      expect(offenders.map((file) => path.relative(".", file))).toEqual([]);
    });
  }

  it("keeps features from importing each other", () => {
    const offenders = files
      .filter((file) => path.relative(srcDir, file).startsWith("features"))
      .filter((file) => {
        const own = path.relative(path.join(srcDir, "features"), file).split(path.sep)[0];
        const imports = [...fs.readFileSync(file, "utf8").matchAll(/from "((?:\.\.\/)+)features\/([a-z0-9-]+)/g)];
        return imports.some((match) => match[2] !== own);
      });
    expect(offenders.map((file) => path.relative(srcDir, file))).toEqual([]);
  });
});

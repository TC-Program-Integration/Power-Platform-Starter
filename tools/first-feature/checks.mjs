/**
 * The file checks of `pnpm first-feature:check`: is the first feature really built, or is it still
 * the scaffold? Each check is { name, ok, hint }. Nothing here runs a command or changes a file.
 */
import fs from "node:fs";
import path from "node:path";
import { pascalCase } from "../features.mjs";
import { check, codeLines, read } from "./shared.mjs";
import { componentChecks, flowChecks } from "./extras.mjs";

const countTests = (text) => (text.match(/^\s*it(\.each)?\(/gm) ?? []).length;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every unit test file of the feature (allowing splits such as `<name>-rules.test.ts`), excluding the CharCounter test. */
function featureUnitTests(root, name) {
  const dir = path.join(root, "test", "unit");
  if (!fs.existsSync(dir)) return "";
  const isOwn = (file) =>
    (file === `${name}.test.ts` || file === `${name}.test.tsx` || file.startsWith(`${name}-`)) &&
    /\.test\.tsx?$/.test(file) &&
    !file.startsWith(`${name}-char-counter.test.`);
  return fs
    .readdirSync(dir)
    .filter(isOwn)
    .map((file) => read(path.join(dir, file)) ?? "")
    .join("\n");
}
/** The template file as `pnpm new:feature` writes it for this feature. */
function scaffold(root, name, relative) {
  const text = read(path.join(root, "tools", "templates", "feature", relative));
  if (text === null) return null;
  const words = name.split("-");
  const title = [words[0][0].toUpperCase() + words[0].slice(1), ...words.slice(1)].join(" ");
  return text
    .replaceAll("__resource__", words.join("_"))
    .replaceAll("__name__", name)
    .replaceAll("__Name__", pascalCase(name))
    .replaceAll("__TitleFr__", title)
    .replaceAll("__Title__", title);
}

/** True when the student wrote at least `min` lines of code that the scaffold does not have. */
function changed(text, original, min) {
  if (text === null) return false;
  const known = new Set(original === null ? [] : codeLines(original));
  return codeLines(text).filter((line) => !known.has(line)).length >= min;
}

const tableOf = (config) => config?.match(/\btable:\s*"([^"]+)"/)?.[1] ?? null;

function mockHasTable(root, relative, table) {
  try {
    return table !== null && table in JSON.parse(read(path.join(root, relative)) ?? "{}").tables;
  } catch {
    return false;
  }
}

/** Expected Dataverse table for the alert flow: `--table`, else `config.ts`, else `<prefix>_callbackrequest`. */
function flowTable(root, name, override) {
  if (override) return override;
  const configTable = tableOf(read(path.join(root, "src", "features", name, "config.ts")));
  if (configTable !== null && configTable !== tableOf(scaffold(root, name, "config.ts"))) return configTable;
  try {
    const prefix = JSON.parse(read(path.join(root, "flows", "solution.json")) ?? "{}").prefix;
    if (typeof prefix === "string" && prefix) return `${prefix}_callbackrequest`;
  } catch {
    // Invalid or missing solution.json falls back to default prefix below.
  }
  return "pidev_callbackrequest";
}

/** Every file check for the feature `name` in the project at `root` (`part`: `"all" | "web" | "flow"`). */
export function fileChecks(root, name, options = {}) {
  const part = options.part ?? "all";
  if (part === "flow") return flowChecks(root, flowTable(root, name, options.table));
  const Name = pascalCase(name);
  const feature = path.join(root, "src", "features", name);
  const own = (relative) => read(path.join(feature, relative));
  const files = [
    "config.ts",
    "schema.ts",
    "logic/rules.ts",
    "page/fields.ts",
    `page/${Name}Page.tsx`,
    "page/index.tsx",
    "command/index.ts",
  ];
  const missing = files.filter((file) => !fs.existsSync(path.join(feature, file)));
  const checks = [
    check(
      `src/features/${name}/ has all its files`,
      missing.length === 0,
      `missing: ${missing.join(", ")}. Create it with: pnpm new:feature ${name}`,
    ),
  ];
  if (missing.length === files.length) return checks;

  const table = tableOf(own("config.ts"));
  const webConfig = read(path.join(root, "webresources.config.mjs")) ?? "";
  const escaped = escapeRegex(name);
  const ownFile = (relative, scaffoldRelative, min, hint) =>
    check(`${relative} is your own`, changed(own(relative), scaffold(root, name, scaffoldRelative), min), hint);
  checks.push(
    check(
      "the feature is listed in webresources.config.mjs",
      new RegExp(`features\\s*:\\s*\\[[^\\]]*["']${escaped}["']`).test(webConfig),
      `add "${name}" to features`,
    ),
    check(
      "the command button is listed in webresources.config.mjs",
      new RegExp(`buttons\\s*:\\s*\\{[\\s\\S]*(?:["']${escaped}["']|\\b${escaped})\\s*:`).test(webConfig),
      `add "${name}": { label: "...", labelFr: "...", table: "contact" } to buttons`,
    ),
    check(
      "config.ts points at your own table",
      table !== null && table !== tableOf(scaffold(root, name, "config.ts")),
      "set target.table, columns and sourceBinding for the exercise table",
    ),
    ownFile("logic/rules.ts", "logic/rules.ts", 8, "write the exercise's rules"),
    ownFile("page/fields.ts", "page/fields.ts", 3, "describe the exercise's fields"),
    ownFile(
      `page/${Name}Page.tsx`,
      "page/__Name__Page.tsx",
      8,
      "change the payload, the layout and the visible fields",
    ),
  );
  for (const [where, relative] of [
    ["the preview", "tools/preview/mock-data.json"],
    ["the tests", "test/fixtures/mock-data.json"],
  ]) {
    checks.push(
      check(
        `the mock data for ${where} has your table`,
        mockHasTable(root, relative, table),
        `add the table to ${relative} (https://tc-program-integration.github.io/docs/internal/guide/8-reference/web-resources/mock-dataverse/)`,
      ),
    );
  }
  const unitTests = featureUnitTests(root, name);
  const baseline = countTests(scaffold(root, name, "tests/unit.test.tsx") ?? "");
  checks.push(
    check(
      "the unit tests cover your rules and your page",
      countTests(unitTests) >= baseline + 5,
      `test/unit/${name}*.test.ts(x) needs at least ${baseline + 5} tests (5 more than the scaffold's ${baseline}; split across ${name}-*.test.ts(x) to stay under 175 lines)`,
    ),
    check(
      `test/e2e/${name}.spec.ts is your own`,
      changed(read(path.join(root, "test", "e2e", `${name}.spec.ts`)), scaffold(root, name, "tests/e2e.spec.ts"), 6),
      "adapt the browser test to your fields",
    ),
    ...componentChecks(root, feature),
    ...(part === "all" ? flowChecks(root, flowTable(root, name, options.table)) : []),
  );
  return checks;
}

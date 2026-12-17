import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

/** tools/flows/python.mjs, the runner of the Python checks (plain JavaScript, loaded by URL). */
interface FlowsRunner {
  flowSuites: { start: string; top: string }[];
  commandsFor: (task: string, dir: string, extra?: string[]) => string[][];
}
const { commandsFor, flowSuites } = (await import(
  /* @vite-ignore */ pathToFileURL(path.resolve("tools/flows/python.mjs")).href
)) as FlowsRunner;

/**
 * Guards the commands against drift: every `pnpm <name>` the docs show as code is a script in
 * package.json (or one of pnpm's own commands), and every flows/ test file is one `pnpm test:flows`
 * finds. A script renamed in one place, or a test folder unittest cannot import, would otherwise go
 * unnoticed: the docs would point at nothing, or the flow tests would stop running while still passing.
 */
const scripts = (JSON.parse(fs.readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }).scripts;

/** pnpm's own commands, which are not scripts. */
const pnpmCommands = new Set(
  "add approve-builds audit config create dlx env exec i init install link list ls outdated pack patch patch-commit prune publish rebuild remove setup store update version why".split(
    " ",
  ),
);
/** Command prefixes of standalone tools documented in the guide outside this repository. */
const otherRepositories = ["orgchart"];
const skipDirs = new Set(["node_modules", "public", "theme", "out", ".venv", "__pycache__"]);

/** Every file under `dir` whose name matches `name`. */
function walk(dir: string, name: RegExp): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (skipDirs.has(entry.name)) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full, name);
    return name.test(entry.name) ? [full] : [];
  });
}

/** The code in a Markdown text: fenced blocks and `inline` spans, where commands are written. */
function code(text: string): string[] {
  const blocks = [...text.matchAll(/^(```+|~~~+)[^\n]*\n([^]*?)^\1\s*$/gm)].map((match) => match[2]);
  const prose = text.replace(/^(```+|~~~+)[^]*?^\1\s*$/gm, "");
  return [...blocks, ...[...prose.matchAll(/`([^`\n]+)`/g)].map((match) => match[1])];
}

/**
 * Whether `name` is a script, a pnpm command, or a command of a tool from another repository. A name
 * ending in ":" is a family (`pnpm dv:*`) or a label (`pnpm build: dist/`): a script must start with it.
 */
function known(name: string): boolean {
  if (otherRepositories.some((tool) => name.split(":")[0] === tool)) return true;
  if (name.endsWith(":"))
    return Object.keys(scripts).some((script) => script.startsWith(name) || `${script}:` === name);
  return name in scripts || pnpmCommands.has(name) || docsScripts.includes(name);
}

/** Whether a folder name can be a Python package that unittest imports (no dash, no leading digit). */
const importable = (name: string) => /^[A-Za-z_]\w*$/.test(name);

/**
 * The shared guide's pages, in the docs repo (TC-Program-Integration/docs): `DOCS_DIR`, or the repo checked out next
 * to this one. Without either, only README.md and CLAUDE.md are read; CI sets DOCS_DIR, so a guide that moved fails
 * there instead of passing with no page read.
 */
const docsRepo = path.resolve(process.env.DOCS_DIR ?? "../docs");
const guideDir = path.join(docsRepo, "src/content/docs/internal/guide");
const guidePages = fs.existsSync(guideDir) ? walk(guideDir, /\.md$/) : [];
/** The docs repo's own scripts (`pnpm preview` there), which its pages about writing the docs show. */
const docsScripts = fs.existsSync(path.join(docsRepo, "package.json"))
  ? Object.keys(
      (JSON.parse(fs.readFileSync(path.join(docsRepo, "package.json"), "utf8")) as { scripts?: object }).scripts ?? {},
    )
  : [];

describe("commands in the docs", () => {
  it("are scripts in package.json or pnpm's own commands", () => {
    expect(process.env.DOCS_DIR === undefined || guidePages.length > 0).toBe(true);
    const pages = [...guidePages, ...["README.md", "CLAUDE.md"].filter((f) => fs.existsSync(f))];
    const unknown = pages.flatMap((page) =>
      code(fs.readFileSync(page, "utf8")).flatMap((snippet) =>
        [...snippet.matchAll(/\bpnpm[ \t]+(?:run[ \t]+)?([a-z][\w:-]*)/g)]
          .map((match) => match[1])
          .filter((name) => !known(name))
          .map((name) => `${path.relative(".", page)}: pnpm ${name}`),
      ),
    );
    expect([...new Set(unknown)]).toEqual([]);
  }, 30_000); // reads every docs page: on a busy machine (pnpm check runs all tests at once) 5 s is not enough
});

/**
 * Guards the kit update: a project receives the scripts listed in kit.json packageJson.scripts, not all
 * of package.json. A guide page that shows `pnpm <name>` for a script the kit does not send would
 * point projects at a command they do not have after `pnpm kit:update`.
 */
describe("kit scripts", () => {
  const kit = JSON.parse(fs.readFileSync("kit.json", "utf8")) as {
    include: string[];
    exclude?: string[];
    packageJson?: { scripts: string[] };
  };
  /** Whether kit.json sends the file (relative, forward slashes) to projects, as tools/kit/files.mjs does. */
  const covers = (entry: string, file: string) => (entry.endsWith("/") ? file.startsWith(entry) : file === entry);
  const shipped = (file: string) =>
    kit.include.some((entry) => covers(entry, file)) && !(kit.exclude ?? []).some((entry) => covers(entry, file));

  // Only the starter's kit.json lists what it sends; a project's kit.json records what it received.
  it.skipIf(!kit.packageJson)(
    "include every script that a guide page shows as `pnpm <name>`",
    () => {
      const sent = new Set(kit.packageJson?.scripts ?? []);
      const missing = guidePages.flatMap((page) => {
        const rel = path.relative(guideDir, page).split(path.sep).join("/");
        return code(fs.readFileSync(page, "utf8")).flatMap((snippet) =>
          [...snippet.matchAll(/\bpnpm[ \t]+(?:run[ \t]+)?([a-z][\w:-]*)/g)]
            .map((match) => match[1])
            .filter((name) => !pnpmCommands.has(name))
            .flatMap((name) => {
              // A family ("dv:") covers every script starting with it, as in known().
              const referred = name.endsWith(":")
                ? Object.keys(scripts).filter((script) => script.startsWith(name))
                : Object.hasOwn(scripts, name)
                  ? [name]
                  : [];
              return referred.filter((script) => !sent.has(script)).map((script) => `${rel}: pnpm ${script}`);
            }),
        );
      });
      expect([...new Set(missing)]).toEqual([]);
    },
    30_000,
  );

  // A project's own flow code and flow tests sit next to the flowkit; kit:push must not send them.
  it.skipIf(!kit.packageJson)("ship the flow build but not a project's own flow code or flow tests", () => {
    expect(shipped("flows/lib/__init__.py")).toBe(true);
    expect(shipped("flows/build-all.py")).toBe(true);
    expect(shipped("flows/tests/build/test_build_all.py")).toBe(true);
    expect(shipped("flows/lib/flowkit/flow.py")).toBe(false);
    expect(shipped("flows/lib/my_project/steps.py")).toBe(false);
    expect(shipped("flows/tests/test_my_flow.py")).toBe(false);
    expect(shipped("flows/tests/test_examples.py")).toBe(false);
  });
});

describe("flow tests", () => {
  const roots = flowSuites.filter((suite) => fs.existsSync(suite.start));

  it("are run by test:flows with unittest discovery", () => {
    expect(scripts["test:flows"]).toBe("node tools/flows/python.mjs test");
    expect(commandsFor("test", ".")).toHaveLength(roots.length);
    expect(commandsFor("lint", ".", ["--fix"])[0]?.slice(0, 3)).toEqual(["ruff", "check", "--fix"]);
  });

  it.each(roots)("are all in folders that test:flows searches and can import ($start)", ({ start, top }) => {
    const missed = walk(path.resolve(start), /^test_.*\.py$/).flatMap((file) => {
      const fromStart = path.relative(path.resolve(start), path.dirname(file));
      if (fromStart.startsWith("..") || !path.resolve(file).startsWith(path.resolve(top))) {
        return [`${path.relative(".", file)}: outside ${start}`];
      }
      const folders = fromStart ? fromStart.split(path.sep) : [];
      const bad = folders.find(
        (_, i) =>
          !importable(folders[i] ?? "") ||
          !fs.existsSync(path.join(path.resolve(start), ...folders.slice(0, i + 1), "__init__.py")),
      );
      return bad ? [`${path.relative(".", file)}: folder ${bad} is not a package (no __init__.py, or not a name)`] : [];
    });
    expect(missed).toEqual([]);
  });
});

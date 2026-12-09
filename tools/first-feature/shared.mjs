/** Small helpers shared by the check modules. */
import fs from "node:fs";

/** The text of a file, or null when it does not exist. */
export const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);

/** One check: { name, ok, hint }. */
export const check = (name, ok, hint) => ({ name, ok: Boolean(ok), hint });

/** Lines of code: not blank, not a comment, not only brackets. */
export const codeLines = (text) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/^(\/\*|\*|\/\/|#)/.test(line) && !/^[)}\]{(,;]+$/.test(line));

/** Parses `pnpm first-feature:check` arguments: `[feature-name] [--web | --flow] [--table <table>]`. */
export function parseFirstFeatureArgs(argv) {
  let name = null;
  let part = "all";
  let table = null;
  const args = argv.filter((arg) => arg !== "--");
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--web" || arg === "--flow") {
      const next = arg === "--web" ? "web" : "flow";
      if (part !== "all" && part !== next) throw new Error("Choose either --web or --flow, not both.");
      part = next;
    } else if (arg === "--table") {
      const value = args[i + 1];
      if (!value || value.startsWith("-")) throw new Error("--table requires a logical table name.");
      table = value;
      i += 1;
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (name !== null) {
      throw new Error(`Unexpected extra argument: ${arg}`);
    } else {
      name = arg;
    }
  }
  return { name: name ?? "callback-request", part, table };
}

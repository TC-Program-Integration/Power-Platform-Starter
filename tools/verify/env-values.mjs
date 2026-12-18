/**
 * The environment variable check of `pnpm dv:verify`: a definition with no environmentvariablevalue
 * row in the environment runs on its default value. Read-only, like the other queries.
 *
 * Only the project's definitions are checked: those with its publisher prefix (flows/solution.json
 * "prefix"), or, when no prefix is set, every definition in its solution (flows/solution.json
 * "uniqueName").
 */
import fs from "node:fs";
import path from "node:path";

/** Pac prints the value id of a linked value row as a GUID; a cell that is one means a value exists. */
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Longest default value shown in a warning. */
const MAX_DEFAULT = 60;

/** Escapes text for an XML attribute value. */
const esc = (value) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Which definitions to check, read from flows/solution.json: { prefix } or { solution }, or
 * undefined when the project has no solution file (then the check is skipped).
 */
export function envScope(projectDir) {
  const file = path.join(projectDir, "flows", "solution.json");
  if (!fs.existsSync(file)) return undefined;
  const solution = JSON.parse(fs.readFileSync(file, "utf8"));
  if (solution.prefix) return { prefix: solution.prefix };
  if (solution.uniqueName) return { solution: solution.uniqueName };
  return undefined;
}

/**
 * FetchXML: each definition in scope with its default value and, through an outer join, the id of
 * its value row in this environment (blank when there is none).
 */
export function envQuery(scope) {
  const filter = scope.prefix
    ? `<filter><condition attribute="schemaname" operator="begins-with" value="${esc(scope.prefix)}_" /></filter>`
    : `<link-entity name="solutioncomponent" from="objectid" to="environmentvariabledefinitionid">
        <filter><condition attribute="componenttype" operator="eq" value="380" /></filter>
        <link-entity name="solution" from="solutionid" to="solutionid">
          <filter><condition attribute="uniquename" operator="eq" value="${esc(scope.solution)}" /></filter>
        </link-entity>
      </link-entity>`;
  return `<fetch><entity name="environmentvariabledefinition"><attribute name="schemaname" /><attribute name="defaultvalue" />
    ${filter}
    <link-entity name="environmentvariablevalue" from="environmentvariabledefinitionid" to="environmentvariabledefinitionid" link-type="outer" alias="v">
      <attribute name="environmentvariablevalueid" />
    </link-entity></entity></fetch>`;
}

/** Shortens a default value to at most MAX_DEFAULT characters, with "..." when cut. */
const shorten = (value) => (value.length > MAX_DEFAULT ? `${value.slice(0, MAX_DEFAULT - 3)}...` : value);

/**
 * One "warn" verdict per definition with no value in the environment. The output rows are pac's
 * text table: schema name, then the default value and the value id (a blank cell disappears).
 */
export function envVerdicts(output) {
  const results = [];
  for (const line of output.split(/\r?\n/)) {
    const [name, ...cells] = line
      .split(/\s{2,}|\t/)
      .map((cell) => cell.trim())
      .filter(Boolean);
    if (!name || name === "schemaname") continue;
    if (cells.some((cell) => GUID.test(cell))) continue;
    const value = cells.join(" ");
    results.push({
      kind: "warning",
      name,
      ok: "warn",
      detail: `runs on its default value: ${shorten(value)}`,
    });
  }
  return results;
}

/** The summary line after the warnings, or null when there are none. */
export function envSummary(count) {
  return count
    ? `${count} environment variable(s) rely on their default: set a current value in each target environment (release checklist)`
    : null;
}

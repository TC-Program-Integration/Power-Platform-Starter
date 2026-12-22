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
/** Every GUID in a text, glued or not (pac prints the ids it adds next to the default value). */
const GUID_ANYWHERE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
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
 * FetchXML: each definition in scope that has no value row in this environment (an outer join kept
 * only where the value is null), with its default value. Every row it returns is a warning, so no
 * id has to be read from pac's table (pac 2.13 adds the definition id and glues joined ids to it).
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
    <link-entity name="environmentvariablevalue" from="environmentvariabledefinitionid" to="environmentvariabledefinitionid" link-type="outer" alias="v" />
    <filter><condition entityname="v" attribute="environmentvariablevalueid" operator="null" /></filter>
    </entity></fetch>`;
}

/** Shortens a default value to at most MAX_DEFAULT characters, with "..." when cut. */
const shorten = (value) => (value.length > MAX_DEFAULT ? `${value.slice(0, MAX_DEFAULT - 3)}...` : value);

/**
 * One "warn" verdict per row of pac's text table (the query returns only definitions with no value):
 * the schema name is the first word; the default value is the rest, without the ids pac adds.
 */
export function envVerdicts(output) {
  const results = [];
  for (const line of output.split(/\r?\n/)) {
    const [name, ...rest] = line.trim().split(/\s+/);
    if (!name || name === "schemaname" || !/^[A-Za-z][\w]*_\w+$/.test(name)) continue;
    const value = rest.join(" ").replace(GUID_ANYWHERE, "").trim();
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

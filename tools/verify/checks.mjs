/**
 * The queries and the verdicts behind `pnpm dv:verify`, kept free of pac so they can be tested.
 * Every query only reads: web resources by name, command buttons (appaction) by unique name,
 * cloud flows (workflow, category 5) by id or name, environment variables (see env-values.mjs).
 */
import { envQuery, envVerdicts } from "./env-values.mjs";

const escapeXml = (value) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const values = (list) => list.map((value) => `<value>${escapeXml(value)}</value>`).join("");

/**
 * FetchXML for everything deploy.json and flows.json say should be in the environment. envScope
 * (from env-values.mjs) adds the environment variable check; without it that check is skipped.
 */
export function queries(deploy, flows, envScope) {
  const result = {};
  if (envScope) result.envValues = envQuery(envScope);
  if (deploy.webResources.length)
    result.webResources = `<fetch><entity name="webresource"><attribute name="name" /><filter>
      <condition attribute="name" operator="in">${values(deploy.webResources.map((r) => r.name))}</condition>
      </filter></entity></fetch>`;
  if (deploy.commands.length)
    result.commands = `<fetch><entity name="appaction"><attribute name="uniquename" /><filter>
      <condition attribute="uniquename" operator="in">${values(deploy.commands.map((c) => c.uniqueName))}</condition>
      </filter></entity></fetch>`;
  if (flows.length)
    result.flows = `<fetch><entity name="workflow"><attribute name="workflowid" /><attribute name="name" />
      <attribute name="statecode" /><filter><condition attribute="category" operator="eq" value="5" />
      <filter type="or">
        <condition attribute="workflowid" operator="in">${values(flows.map((f) => f.workflowId))}</condition>
        <condition attribute="name" operator="in">${values(flows.map((f) => f.name))}</condition>
      </filter></filter></entity></fetch>`;
  return result;
}

/**
 * The output lines (pac prints a text table) holding `text` between spaces or line ends. Not split into cells:
 * pac pads a column only to its widest value, so cells can be one space apart.
 */
const linesWith = (output, text) =>
  output.split(/\r?\n/).filter((line) => ` ${line.trim().replace(/\s+/g, " ")} `.includes(` ${text} `));

/** True when pac's flow row says the flow is on (statecode "Activated" or 1). */
const isOn = (line) => /(^|\s)(Activated|1)(\s|$)/.test(line) && !/(^|\s)(Draft|Suspended)(\s|$)/.test(line);

/**
 * Verdicts from the query outputs: [{ kind, name, ok, detail }]. A failed query gives one
 * "unknown" verdict per item instead of a wrong "missing".
 */
export function verdicts(deploy, flows, outputs) {
  const results = [];
  const each = (kind, items, query, judge) => {
    for (const item of items) {
      const output = outputs[query];
      if (!output?.ok) results.push({ kind, name: item.label, ok: null, detail: "could not check (query failed)" });
      else results.push({ kind, name: item.label, ...judge(output.output, item) });
    }
  };
  const resources = deploy.webResources.map((r) => ({ label: r.name, key: r.name }));
  each("Web resource", resources, "webResources", (out, r) =>
    linesWith(out, r.key).length ? { ok: true, detail: "exists" } : { ok: false, detail: "missing: upload it" },
  );
  const buttons = deploy.commands.map((c) => ({ label: `${c.label} (${c.table})`, key: c.uniqueName }));
  each("Command button", buttons, "commands", (out, c) =>
    linesWith(out, c.key).length
      ? { ok: true, detail: "exists" }
      : { ok: false, detail: "missing: create it with the Command Buttons tool" },
  );
  each(
    "Flow",
    flows.map((f) => ({ label: f.name, ...f })),
    "flows",
    (out, f) => {
      const lines = [...linesWith(out, f.workflowId), ...linesWith(out, f.name)];
      if (!lines.length) return { ok: false, detail: "missing: import the solution once" };
      return lines.some(isOn) ? { ok: true, detail: "exists, on" } : { ok: false, detail: "exists but is off" };
    },
  );
  if ("envValues" in outputs) {
    const output = outputs.envValues;
    if (output.ok) results.push(...envVerdicts(output.output));
    else
      results.push({
        kind: "warning",
        name: "Environment variables",
        ok: null,
        detail: "could not check (query failed)",
      });
  }
  return results;
}

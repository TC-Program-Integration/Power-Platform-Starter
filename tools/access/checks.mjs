/**
 * The queries and verdicts behind `pnpm dv:access`, kept free of pac so they can be tested.
 * Everything is read-only: the user, their security roles (direct and through teams), their
 * teams, and the publisher and solution the project deploys to.
 */
const escapeXml = (value) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The systemuser filter: by email, or the signed-in user when there is none. */
const userFilter = (email) =>
  email
    ? `<filter><condition attribute="internalemailaddress" operator="eq" value="${escapeXml(email)}" /></filter>`
    : '<filter><condition attribute="systemuserid" operator="eq-userid" /></filter>';

/** FetchXML for one user's access and for the project's publisher and solution. */
export function queries(email, { prefix, solution }) {
  const user = `<link-entity name="systemuser" from="systemuserid" to="systemuserid">${userFilter(email)}</link-entity>`;
  return {
    user: `<fetch count="1"><entity name="systemuser"><attribute name="fullname" /><attribute name="isdisabled" />
      <attribute name="businessunitid" />${userFilter(email)}</entity></fetch>`,
    roles: `<fetch distinct="true"><entity name="role"><attribute name="name" />
      <link-entity name="systemuserroles" from="roleid" to="roleid" intersect="true">${user}</link-entity></entity></fetch>`,
    teamRoles: `<fetch distinct="true"><entity name="role"><attribute name="name" />
      <link-entity name="teamroles" from="roleid" to="roleid" intersect="true">
      <link-entity name="teammembership" from="teamid" to="teamid" intersect="true">${user}</link-entity>
      </link-entity></entity></fetch>`,
    teams: `<fetch distinct="true"><entity name="team"><attribute name="name" />
      <link-entity name="teammembership" from="teamid" to="teamid" intersect="true">${user}</link-entity></entity></fetch>`,
    publisher: `<fetch count="1"><entity name="publisher"><attribute name="uniquename" /><filter>
      <condition attribute="customizationprefix" operator="eq" value="${escapeXml(prefix)}" /></filter></entity></fetch>`,
    solution: `<fetch count="1"><entity name="solution"><attribute name="uniquename" /><filter>
      <condition attribute="uniquename" operator="eq" value="${escapeXml(solution)}" /></filter></entity></fetch>`,
  };
}

/**
 * Verdicts from parsed query results ({ key: rows[] | null }, null = the query failed):
 * [{ check, ok, detail }]. `roles` are the role names the user needs.
 */
export function verdicts(results, { roles, prefix, solution }) {
  const out = [];
  const add = (check, ok, detail) => out.push({ check, ok, detail });
  const user = results.user?.[0];
  if (!results.user) add("User", null, "could not read users");
  else if (!user) add("User", false, "not found in this environment: ask an admin to add them");
  else if (/^(true|yes|1)$/i.test(user.isdisabled ?? "")) add("User", false, `${user.fullname} is disabled`);
  else add("User", true, `${user.fullname}${user.businessunitid ? `, business unit ${user.businessunitid}` : ""}`);

  const has = new Map();
  for (const [key, how] of [
    ["roles", "directly"],
    ["teamRoles", "through a team"],
  ])
    for (const row of results[key] ?? []) if (!has.has(row.name)) has.set(row.name, how);
  for (const role of roles) {
    if (!results.roles || !results.teamRoles) add(`Role: ${role}`, null, "could not read roles");
    else add(`Role: ${role}`, has.has(role), has.get(role) ?? "missing: ask an admin to assign it");
  }
  const teams = (results.teams ?? []).map((row) => row.name);
  add("Teams", results.teams ? true : null, results.teams ? teams.join(", ") || "none" : "could not read teams");
  add(
    `Publisher (prefix ${prefix})`,
    results.publisher ? results.publisher.length > 0 : null,
    results.publisher?.[0]?.uniquename ?? (results.publisher ? "missing: create it once" : "could not read"),
  );
  add(
    `Solution ${solution}`,
    results.solution ? results.solution.length > 0 : null,
    results.solution?.length
      ? "exists"
      : results.solution
        ? "missing: create it or import the flows once"
        : "could not read",
  );
  return out;
}

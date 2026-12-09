/**
 * The reading half of the Xrm stand-in (tools/preview/mock-xrm.js): finds tables and rows in
 * window.mockData, turns a row into a Web API response, and applies $select, $filter, $orderby
 * and $top. Loaded before mock-xrm.js, which uses it through window.mockQuery.
 */
(function () {
  const FORMATTED = "@OData.Community.Display.V1.FormattedValue";
  const clean = (id) =>
    String(id ?? "")
      .replace(/[{}]/g, "")
      .toLowerCase();

  function table(name) {
    const entry = window.mockData.tables[name];
    if (!entry) throw new Error(`The mock data has no table "${name}". Add it to the mock data file.`);
    return entry;
  }
  const idField = (name) => table(name).idField || `${name}id`;

  /** Expands {id, name} lookups into the value + formatted value pair the Web API returns. */
  function toResponse(row, select) {
    const out = {};
    for (const [key, value] of Object.entries(row)) {
      if (select && !select.includes(key.split("@")[0])) continue;
      if (value && typeof value === "object" && "id" in value) {
        out[key] = value.id;
        out[`${key}${FORMATTED}`] = value.name;
      } else {
        out[key] = value;
      }
    }
    return out;
  }

  const rawValue = (field) => (field && typeof field === "object" && "id" in field ? field.id : field);

  function parseOptions(options) {
    const params = new URLSearchParams(String(options || "").replace(/^\?/, ""));
    const [orderField, direction] = (params.get("$orderby") || "").split(" ");
    return {
      select: params.get("$select")?.split(","),
      filter: params.get("$filter"),
      top: Number(params.get("$top")) || undefined,
      orderby: orderField || undefined,
      descending: direction === "desc",
    };
  }

  /** "<field> eq|ne <value>" conditions joined with "and"; other conditions are ignored. */
  function matches(row, filter) {
    if (!filter) return true;
    return filter.split(/\s+and\s+/i).every((condition) => {
      const [, field, op, raw] = condition.trim().match(/^(\S+)\s+(eq|ne)\s+(.+)$/i) || [];
      if (!field) return true;
      const expected = raw === "null" ? "" : raw.replace(/^'(.*)'$/, "$1").replace(/''/g, "'");
      const actual = field === "statecode" ? (row.statecode ?? 0) : rawValue(row[field]);
      const equal = clean(actual) === clean(expected);
      return op.toLowerCase() === "eq" ? equal : !equal;
    });
  }

  /** The FetchXML subset used by submissions: lookup joins, nested filters, ordering and paging.
   * Unsupported conditions fail rather than silently displaying unfiltered sample records.
   */
  function fetchRows(name, options) {
    const raw = options.slice("?fetchXml=".length);
    const xml = new DOMParser().parseFromString(raw.startsWith("<") ? raw : decodeURIComponent(raw), "text/xml");
    const entity = xml.querySelector("fetch > entity");
    if (xml.querySelector("parsererror") || entity?.getAttribute("name") !== name)
      throw new Error("Invalid preview FetchXML.");
    const children = (node, tag) => [...node.children].filter((child) => child.tagName === tag);
    const value = (row, column) => rawValue(row?.[column] ?? row?.[`_${column}_value`]);
    const filtersMatch = (node, row, aliases) => {
      const checks = [...node.children].map((child) => {
        if (child.tagName === "filter") return filtersMatch(child, row, aliases);
        if (child.tagName !== "condition") throw new Error("Unsupported preview FetchXML filter.");
        const alias = child.getAttribute("entityname");
        const actual = value(alias ? aliases[alias] : row, child.getAttribute("attribute"));
        const expected = child.getAttribute("value");
        switch (child.getAttribute("operator")) {
          case "eq":
            return actual != null && clean(actual) === clean(expected);
          case "ne":
            return actual != null && clean(actual) !== clean(expected);
          case "null":
            return actual == null;
          case "not-null":
            return actual != null;
          default:
            throw new Error("Unsupported preview FetchXML operator.");
        }
      });
      return node.getAttribute("type") === "or" ? checks.some(Boolean) : checks.every(Boolean);
    };
    let rows = table(name).records.filter((row) => {
      const aliases = {};
      for (const link of children(entity, "link-entity")) {
        const type = link.getAttribute("link-type") || "inner";
        if (!["inner", "outer"].includes(type)) throw new Error("Unsupported preview FetchXML join.");
        const target = value(row, link.getAttribute("to"));
        const linked = table(link.getAttribute("name")).records.find(
          (candidate) => target != null && clean(value(candidate, link.getAttribute("from"))) === clean(target),
        );
        aliases[link.getAttribute("alias") || link.getAttribute("name")] = linked;
        if (!linked && type === "inner") return false;
      }
      return children(entity, "filter").every((filter) => filtersMatch(filter, row, aliases));
    });
    const orders = children(entity, "order");
    rows = [...rows].sort((a, b) => {
      for (const order of orders) {
        const field = order.getAttribute("attribute");
        const difference = String(value(a, field) ?? "").localeCompare(String(value(b, field) ?? ""));
        if (difference) return order.getAttribute("descending") === "true" ? -difference : difference;
      }
      return 0;
    });
    const count = Number(xml.documentElement.getAttribute("count")) || 5000;
    const page = Number(xml.documentElement.getAttribute("page")) || 1;
    const select = children(entity, "attribute").map((attribute) => attribute.getAttribute("name"));
    return {
      entities: rows.slice((page - 1) * count, page * count).map((row) => toResponse(row, select)),
      // Like the server: another page exists when rows remain after this one.
      moreRecords: page * count < rows.length,
    };
  }

  window.mockQuery = { clean, table, idField, toResponse, rawValue, parseOptions, matches, fetchRows };
})();

/**
 * The OData $filter reader of the Xrm stand-in: parses a filter once and tests rows against it, the way Dataverse
 * would. It reads comparisons (eq, ne, lt, le, gt, ge), contains/startswith/endswith, and, or, not and brackets, with
 * text, number, true/false, null, GUID and date values. Anything else throws, so a test never sees rows the real
 * server would have filtered out. Loaded before mock-query.js, which uses it through window.mockFilter.
 */
(function () {
  const COMPARE = ["eq", "ne", "lt", "le", "gt", "ge"];
  const FUNCTIONS = ["contains", "startswith", "endswith"];
  const cache = new Map();

  /** Splits a filter into brackets, commas, quoted texts and words. */
  function tokens(filter) {
    const found = String(filter).match(/'(?:[^']|'')*'|[(),]|[^\s(),']+/g) || [];
    return found.map((text) => (text.startsWith("'") ? { text: text.slice(1, -1).replace(/''/g, "'") } : text));
  }

  /** A literal: { text } for a quoted value, null, a boolean, a number, or a GUID or date kept as text. */
  function literal(token, fail) {
    if (token && typeof token === "object") return token.text;
    if (token === undefined || ["(", ")", ","].includes(token)) fail();
    if (token === "null") return null;
    if (token === "true" || token === "false") return token === "true";
    if (/^-?\d+(\.\d+)?$/.test(token)) return Number(token);
    if (/^[0-9a-f-]{36}$/i.test(token) || /^\d{4}-\d{2}-\d{2}/.test(token)) return token;
    return fail();
  }

  /** Parses a filter into a test function of (valueOf), where valueOf(field) gives a row's value. */
  function parse(filter) {
    const list = tokens(filter);
    let at = 0;
    const fail = () => {
      throw new Error(`The preview cannot read the filter "${filter}" (near "${String(list[at] ?? "the end")}").`);
    };
    const next = () => list[at++];
    const peek = (word) => typeof list[at] === "string" && list[at].toLowerCase() === word;
    const expect = (word) => (peek(word) ? next() : fail());
    const field = () => (typeof list[at] === "string" && /^[A-Za-z_][\w./]*$/.test(list[at]) ? next() : fail());

    function primary() {
      if (peek("(")) {
        next();
        const inner = or();
        expect(")");
        return inner;
      }
      if (peek("not")) {
        next();
        const inner = primary();
        return (valueOf) => !inner(valueOf);
      }
      const name = typeof list[at] === "string" ? list[at].toLowerCase() : "";
      if (FUNCTIONS.includes(name) && list[at + 1] === "(") {
        next();
        next();
        const column = field();
        expect(",");
        const value = literal(next(), fail);
        expect(")");
        return (valueOf) => window.mockFilter.text(name, valueOf(column), value);
      }
      const column = field();
      const op = String(next() ?? "").toLowerCase();
      if (!COMPARE.includes(op)) fail();
      const value = literal(next(), fail);
      return (valueOf) => window.mockFilter.compare(op, valueOf(column), value);
    }
    function and() {
      let left = primary();
      while (peek("and")) {
        next();
        const [a, b] = [left, primary()];
        left = (valueOf) => a(valueOf) && b(valueOf);
      }
      return left;
    }
    function or() {
      let left = and();
      while (peek("or")) {
        next();
        const [a, b] = [left, and()];
        left = (valueOf) => a(valueOf) || b(valueOf);
      }
      return left;
    }
    const test = or();
    if (at < list.length) fail();
    return test;
  }

  const empty = (value) => value === null || value === undefined || value === "";
  const clean = (value) =>
    String(value ?? "")
      .replace(/[{}]/g, "")
      .toLowerCase();
  const isDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value);

  /** Orders two values: numbers as numbers, dates as instants, anything else as text. */
  function order(actual, expected) {
    if (typeof expected === "number") return Number(actual) - expected;
    if (isDate(actual) && isDate(expected)) return Date.parse(actual) - Date.parse(expected);
    return clean(actual).localeCompare(clean(expected));
  }

  /** A comparison as Dataverse does it: null equals only null, and a null is never less or greater. */
  function compare(op, actual, expected) {
    if (expected === null || empty(actual)) {
      const same = expected === null ? empty(actual) : false;
      return op === "eq" ? same : op === "ne" ? !same : false;
    }
    if (op === "eq" || op === "ne") {
      const same = typeof expected === "boolean" ? Boolean(actual) === expected : order(actual, expected) === 0;
      return op === "eq" ? same : !same;
    }
    const difference = order(actual, expected);
    return { lt: difference < 0, le: difference <= 0, gt: difference > 0, ge: difference >= 0 }[op];
  }

  /** contains, startswith and endswith, without regard to case; a null never matches. */
  function text(name, actual, expected) {
    if (empty(actual)) return false;
    const [value, part] = [clean(actual), clean(expected)];
    return name === "contains"
      ? value.includes(part)
      : name === "startswith"
        ? value.startsWith(part)
        : value.endsWith(part);
  }

  /** Whether a row passes a filter; valueOf(field) reads the row. An empty filter passes every row. */
  function test(filter, valueOf) {
    if (!filter) return true;
    if (!cache.has(filter)) cache.set(filter, parse(filter));
    return cache.get(filter)(valueOf);
  }

  window.mockFilter = { test, compare, text, parse };
})();

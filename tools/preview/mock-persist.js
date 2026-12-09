/**
 * The optional memory of the Xrm stand-in (tools/preview/mock-xrm.js): with window.mockPersist set, creates, updates
 * and deletes change window.mockData until the page reloads, so a page can read back what it wrote. Off by default:
 * the preview saves nothing, unless the mock data file has "persist": true. Loaded after mock-query.js and before mock-xrm.js, which uses it as window.mockStore.
 */
(function () {
  const { clean, table, idField } = window.mockQuery;
  const data = window.mockData;

  function lookupRow(path) {
    const [, set, id] = String(path).match(/^\/?([^(]+)\(([^)]+)\)$/) || [];
    const name = Object.keys(data.tables).find((key) => (data.tables[key].entitySet || `${key}s`) === set);
    const row = name && table(name).records.find((r) => clean(r[idField(name)]) === clean(id));
    return id ? { id, name: row ? row[table(name).nameField] || "" : "" } : null;
  }
  function toRow(payload) {
    const row = {};
    for (const [key, value] of Object.entries(payload || {})) {
      const bind = key.match(/^(.+)@odata\.bind$/);
      if (bind) row[`_${bind[1].toLowerCase()}_value`] = value ? lookupRow(value) : null;
      else row[key] = value;
    }
    return row;
  }
  window.mockStore = {
    create(name, id, payload) {
      if (window.mockPersist)
        table(name).records.push({ [idField(name)]: id, createdon: new Date().toISOString(), ...toRow(payload) });
    },
    update(name, id, payload) {
      // "persistUpdatesInMemory" keeps only updates (a page that decides on a row and reads it back) and needs the row.
      const updatesOnly = data.persistUpdatesInMemory;
      if (!window.mockPersist && !updatesOnly) return;
      const row = table(name).records.find((r) => clean(r[idField(name)]) === clean(id));
      if (!row && updatesOnly) throw new Error(`No mock ${name} record ${id}.`);
      if (!row) return;
      Object.assign(row, toRow(payload));
      for (const [column, value] of Object.entries(payload || {})) {
        const choices = data.choices?.[`${name}.${column}`] ?? data.choices?.[column];
        const label = Array.isArray(choices) ? choices.find(([key]) => key === value)?.[1] : undefined;
        if (label) row[`${column}@OData.Community.Display.V1.FormattedValue`] = label;
      }
    },
    remove(name, id) {
      if (!window.mockPersist) return;
      const entry = table(name);
      entry.records = entry.records.filter((r) => clean(r[idField(name)]) !== clean(id));
    },
  };
})();

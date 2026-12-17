/**
 * Stand-in for the Power Apps client API (Xrm), used by the local preview and the tests.
 * It answers from window.mockData (tools/preview/mock-data.json or a test fixture), so
 * pages run without Dataverse. Writes are never saved: they are recorded in
 * window.mockWrites, shown in the preview's log panel and printed in the terminal.
 *
 * Make an operation fail with window.mockFailures, e.g. { createRecord: "Network error" }
 * or { Associate: "..." } (the names of the WebApi methods and execute operations).
 *
 * The row lookup and filtering are in mock-query.js, which must load first.
 *
 * Supported: getGlobalContext, getEntityMetadata, retrieveRecord, retrieveMultipleRecords
 * ($select, $filter with "eq"/"ne" joined by "and", $orderby, $top, and the submissions FetchXML subset), createRecord,
 * updateRecord, deleteRecord, online.execute (Associate/Disassociate), and the alert,
 * confirm, error, openForm and navigateTo dialogs.
 */
(function () {
  const { clean, table, idField, toResponse, rawValue, parseOptions, matches, fetchRows } = window.mockQuery;
  const data = window.mockData;
  window.mockWrites = [];
  window.mockAlerts = window.mockAlerts || [];

  function record(type, table, id, payload) {
    window.mockWrites.push({ type, table, id, payload });
    const failure = window.mockFailures?.[type];
    if (failure) throw new Error(failure);
  }
  function log(title, detail) {
    window.previewLog?.(title, detail);
    fetch("/__log", {
      method: "POST",
      body: detail === undefined ? title : `${title}\n${JSON.stringify(detail, null, 2)}`,
    }).catch(() => undefined); // the log server is optional (tests run without it)
  }

  const persist = window.mockStore;
  /** One request of executeMultiple, applied like the single calls above; the answer has the id header a create gives. */
  function applyRequest(request) {
    const operation = request.getMetadata().operationName;
    if (operation === "Create") {
      const id = crypto.randomUUID();
      record("createRecord", request.etn, id, request.payload);
      persist.create(request.etn, id, request.payload);
      return {
        ok: true,
        status: 204,
        headers: { "OData-EntityId": `${location.origin}/api/data/v9.2/${request.etn}s(${id})` },
      };
    }
    if (operation === "Update") {
      record("updateRecord", request.etn, request.id, request.payload);
      persist.update(request.etn, request.id, request.payload);
    } else {
      const { entityType, id } = request.entityReference;
      record("deleteRecord", entityType, id);
      persist.remove(entityType, id);
    }
    return { ok: true, status: 204 };
  }
  window.Xrm = {
    Utility: {
      getGlobalContext: () => ({
        getClientUrl: () => location.origin,
        organizationSettings: { uniqueName: "local-preview" },
        userSettings: {
          userId: `{${data.user.id.toUpperCase()}}`,
          userName: data.user.fullname,
          languageId: data.user.languageId || 1033,
          roles: {
            get: () => (data.user.roles ?? []).map((role) => ({ id: `{${role.id.toUpperCase()}}`, name: role.name })),
          },
        },
      }),
      async getEntityMetadata(name) {
        const entry = table(name);
        return {
          LogicalName: name,
          EntitySetName: entry.entitySet || `${name}s`,
          PrimaryIdAttribute: idField(name),
          PrimaryNameAttribute: entry.nameField,
        };
      },
    },
    WebApi: {
      async retrieveRecord(name, id, options) {
        const row = table(name).records.find((r) => clean(r[idField(name)]) === clean(id));
        if (!row) throw new Error(`The mock data has no ${name} record with id ${id}.`);
        return toResponse(row, parseOptions(options).select);
      },
      async retrieveMultipleRecords(name, options) {
        if (options?.startsWith("?fetchXml=")) return fetchRows(name, options);
        const { select, filter, top, orderby, descending } = parseOptions(options);
        let rows = table(name).records.filter((row) => matches(row, filter));
        if (orderby) {
          rows = [...rows].sort((a, b) =>
            String(rawValue(a[orderby]) ?? "").localeCompare(String(rawValue(b[orderby]) ?? "")),
          );
          if (descending) rows.reverse();
        }
        if (top) rows = rows.slice(0, top);
        return { entities: rows.map((row) => toResponse(row, select)) };
      },
      async createRecord(name, payload) {
        const id = crypto.randomUUID();
        log(`createRecord ${name} → ${id} (not saved)`, payload);
        record("createRecord", name, id, payload);
        persist.create(name, id, payload);
        return { entityType: name, id };
      },
      async updateRecord(name, id, payload) {
        log(`updateRecord ${name}(${id}) (not saved)`, payload);
        record("updateRecord", name, id, payload);
        persist.update(name, id, payload);
        return { entityType: name, id };
      },
      async deleteRecord(name, id) {
        log(`deleteRecord ${name}(${id}) (not saved)`);
        record("deleteRecord", name, id);
        persist.remove(name, id);
        return { entityType: name, id };
      },
      online: {
        /** One change set: every request applies, or (when mockFailures.executeMultiple is set) none does. */
        async executeMultiple(groups) {
          const failure = window.mockFailures?.executeMultiple;
          if (failure) throw new Error(failure);
          return groups.flat().map(applyRequest);
        },
        async execute(request) {
          const operation = request.getMetadata?.().operationName;
          log(
            `${operation} ${request.target?.entityType}(${request.target?.id}) via ${request.relationship} (not saved)`,
            request.relatedEntities,
          );
          record(operation, request.target?.entityType, request.target?.id, {
            relationship: request.relationship,
            relatedEntities: request.relatedEntities,
          });
          return { ok: true, status: 204 };
        },
      },
    },
    Navigation: {
      async openAlertDialog(alert) {
        log(`Alert: ${alert.text}`);
        window.mockAlerts.push(alert.text);
        window.alert(alert.text);
        return {};
      },
      async openConfirmDialog(confirm) {
        log(`Confirm: ${confirm.text}`);
        return { confirmed: window.confirm(confirm.text) };
      },
      async openErrorDialog(error) {
        log(`Error dialog: ${error.message}`, error.details);
        window.mockAlerts.push(error.message);
        return {};
      },
      async openForm(options) {
        log(`openForm ${options.entityName} ${options.entityId || "(new)"}`);
        record("openForm", options.entityName, options.entityId);
        return {};
      },
      async navigateTo(page, options) {
        log(`navigateTo ${page.webresourceName || page.entityName}`, { page, options });
        record("navigateTo", page.webresourceName, undefined, { page, options });
        return {};
      },
    },
  };
})();

/**
 * Installs the same Xrm stand-in the local preview uses (tools/preview/mock-xrm.js, mock-persist.js and mock-query.js) on the
 * fixed test data in test/fixtures/mock-data.json, so code runs as it does in Dataverse.
 *
 *   const dv = installMockDataverse((data) => { data.tables.account.records = []; });
 *   ... run the code ...
 *   expect(dv.writes()).toEqual([...]);
 */
import fs from "node:fs";
import path from "node:path";
import { Metadata } from "@core";
// @ts-expect-error: plain JavaScript module shared with the preview
import { metadataResponse } from "../../tools/preview/mock-metadata.mjs";

const fixtureFile = path.resolve("test/fixtures/mock-data.json");
const mockSources = ["mock-filter.js", "mock-query.js", "mock-persist.js", "mock-xrm.js"].map((file) =>
  fs.readFileSync(path.resolve("tools/preview", file), "utf8"),
);

export interface MockData {
  /** The signed-in user; `languageId` (default 1033; 1036 for French) and `roles` are exposed on userSettings. */
  user: { id: string; fullname: string; languageId?: number; roles?: { id: string; name: string }[] };
  sources?: string[];
  tables: Record<
    string,
    {
      nameField: string;
      idField?: string;
      entitySet?: string;
      displayName?: string | { en: string; fr: string };
      records: Record<string, unknown>[];
    }
  >;
  choices?: Record<string, unknown>;
  relationships?: Record<
    string,
    {
      Entity1LogicalName: string;
      Entity2LogicalName: string;
      Entity1NavigationPropertyName: string;
      Entity2NavigationPropertyName: string;
    }
  >;
}

export interface MockWrite {
  type: string;
  table: string;
  id: string;
  payload?: Record<string, unknown>;
}

/** The globals the preview's Xrm stand-in reads and writes on window. */
interface MockWindow {
  mockData: MockData;
  mockFailures: Record<string, string> | undefined;
  mockAlerts: string[];
  mockWrites: MockWrite[];
  previewLog: () => void;
  alert: () => void;
  confirm: () => boolean;
  Xrm?: unknown;
}

export interface MockDataverse {
  data: MockData;
  /** Creates, updates, deletes, links and form opens, in order. */
  writes: () => MockWrite[];
  /** Makes operations throw, e.g. fail({ createRecord: "Network error" }). */
  fail: (failures: Record<string, string>) => void;
  /** Alerts and error dialogs shown, in order. */
  alerts: () => string[];
}

/** A fresh copy of the fixture data. */
export function loadFixture(): MockData {
  return JSON.parse(fs.readFileSync(fixtureFile, "utf8"));
}

/** Installs window.Xrm on the fixture data. `edit` can change the data first. */
export function installMockDataverse(edit?: (data: MockData) => void): MockDataverse {
  const data = loadFixture();
  edit?.(data);
  Metadata.clearCache();

  const w = window as unknown as MockWindow;
  w.mockData = data;
  w.mockFailures = undefined;
  w.mockAlerts = [];
  w.previewLog = () => {};
  w.alert = () => {};
  w.confirm = () => true;

  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = new URL(String(input), window.location.origin);
    if (url.pathname === "/__log") return new Response(null, { status: 204 });
    const { status, body } = metadataResponse(decodeURIComponent(url.pathname + url.search), data);
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  };

  for (const source of mockSources) new Function(source)();

  return {
    data,
    writes: () => w.mockWrites,
    fail: (failures) => {
      w.mockFailures = failures;
    },
    alerts: () => w.mockAlerts,
  };
}

/** Record ids used in the fixture. */
export const Ids = {
  user: "11111111-1111-1111-1111-111111111111",
  account: "a1000000-0000-0000-0000-000000000001",
  otherAccount: "a1000000-0000-0000-0000-000000000002",
  closedAccount: "a1000000-0000-0000-0000-000000000009",
  contact: "c1000000-0000-0000-0000-000000000001",
} as const;

/** Sets the URL a dialog page is opened with: ?data=table=<table>&id=<id>, like openRecordDialog. */
export function openWithRecord(table: string, id: string): void {
  window.history.replaceState(null, "", `/?data=${encodeURIComponent(`table=${table}&id=${id}`)}`);
}

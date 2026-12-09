import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

type Row = Record<string, string>;
interface PullModule {
  parseTable: (output: string) => Row[];
  mockTable: (entity: Row, rows: Row[], fields: { idField: string; nameField?: string }) => Record<string, unknown>;
  mockChoices: (table: string, rows: Row[]) => Record<string, [number, string, string?][]>;
  configSnippet: (table: string, entitySet: string, columns: string[]) => string;
}

/** tools/pull/parse.mjs is plain JavaScript; load it by URL so TypeScript does not need types for it. */
const load = async () =>
  (await import(/* @vite-ignore */ pathToFileURL(path.resolve("tools/pull/parse.mjs")).href)) as PullModule;

const table = [
  "taskid                                subject             prioritycode",
  "-------------------------------------------------------------------",
  "aaaaaaaa-0000-0000-0000-000000000001  Call back  later    1",
  "aaaaaaaa-0000-0000-0000-000000000002  Send the report",
].join("\n");

describe("dv:pull", () => {
  it("reads pac's table by header position, keeping double spaces inside a cell", async () => {
    const { parseTable } = await load();
    expect(parseTable(table)).toEqual([
      { taskid: "aaaaaaaa-0000-0000-0000-000000000001", subject: "Call back  later", prioritycode: "1" },
      { taskid: "aaaaaaaa-0000-0000-0000-000000000002", subject: "Send the report", prioritycode: "" },
    ]);
    expect(parseTable("")).toEqual([]);
  });

  it("builds the mock-data table and choices", async () => {
    const { parseTable, mockTable, mockChoices } = await load();
    const entity = { name: "task", entitysetname: "tasks", objecttypecode: "4212" };
    expect(mockTable(entity, parseTable(table), { idField: "taskid", nameField: "subject" })).toEqual({
      entitySet: "tasks",
      idField: "taskid",
      nameField: "subject",
      records: [
        { taskid: "aaaaaaaa-0000-0000-0000-000000000001", subject: "Call back  later", prioritycode: 1 },
        { taskid: "aaaaaaaa-0000-0000-0000-000000000002", subject: "Send the report", prioritycode: null },
      ],
    });
    const options = [
      { attributename: "prioritycode", attributevalue: "2", value: "High" },
      { attributename: "prioritycode", attributevalue: "0", value: "Low" },
    ];
    expect(mockChoices("task", options)).toEqual({
      "task.prioritycode": [
        [0, "Low"],
        [2, "High"],
      ],
    });
  });

  it("pairs English (1033) and French (1036) stringmap rows into bilingual choice tuples", async () => {
    const { mockChoices } = await load();
    expect(
      mockChoices("task", [
        { attributename: "prioritycode", attributevalue: "1", langid: "1036", value: "Normale" },
        { attributename: "prioritycode", attributevalue: "0", langid: "1033", value: "Low" },
        { attributename: "prioritycode", attributevalue: "0", langid: "1036", value: "Basse" },
        { attributename: "prioritycode", attributevalue: "1", langid: "1033", value: "Normal" },
      ]),
    ).toEqual({
      "task.prioritycode": [
        [0, "Low", "Basse"],
        [1, "Normal", "Normale"],
      ],
    });
  });

  it("prints config.ts names without the publisher prefix", async () => {
    const { configSnippet } = await load();
    const snippet = configSnippet("pidev_callback", "pidev_callbacks", ["pidev_due_date", "subject"]);
    expect(snippet).toContain('table: "pidev_callback", // Web API entity set: pidev_callbacks');
    expect(snippet).toContain('dueDate: "pidev_due_date",');
    expect(snippet).toContain('subject: "subject",');
  });
});

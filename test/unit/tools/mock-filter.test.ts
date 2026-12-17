/**
 * The preview's OData $filter reader (tools/preview/mock-filter.js): it filters rows as Dataverse does and refuses
 * a filter it cannot read, so tests never see rows the real server would have left out.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

/** The reader's interface, as the script puts it on window. */
interface MockFilter {
  test(filter: string | undefined, valueOf: (field: string) => unknown): boolean;
}

let reader: MockFilter;

beforeAll(() => {
  new Function(fs.readFileSync(path.resolve("tools/preview/mock-filter.js"), "utf8"))();
  reader = (window as unknown as { mockFilter: MockFilter }).mockFilter;
});

/** Whether a row (a plain object) passes a filter. */
const passes = (filter: string, row: Record<string, unknown>): boolean => reader.test(filter, (field) => row[field]);

describe("mock $filter reader", () => {
  const row = { name: "Alpha O'Neil", count: 5, start: "2026-12-10T05:00:00Z", flag: true, empty: null };

  it("passes every row when there is no filter", () => {
    expect(reader.test(undefined, () => undefined)).toBe(true);
    expect(reader.test("", () => undefined)).toBe(true);
  });

  it("compares text without regard to case, and escaped quotes", () => {
    expect(passes("name eq 'alpha o''neil'", row)).toBe(true);
    expect(passes("name ne 'Alpha O''Neil'", row)).toBe(false);
  });

  it("orders numbers and dates", () => {
    expect(passes("count gt 4 and count le 5", row)).toBe(true);
    expect(passes("count lt 5", row)).toBe(false);
    expect(passes("start ge 2026-12-10T00:00:00Z and start lt 2026-12-11T00:00:00Z", row)).toBe(true);
    expect(passes("start lt '2026-12-01'", row)).toBe(false);
  });

  it("treats null as Dataverse does", () => {
    expect(passes("empty eq null", row)).toBe(true);
    expect(passes("empty ne null", row)).toBe(false);
    expect(passes("empty lt 3", row)).toBe(false);
    expect(passes("missing eq null", row)).toBe(true);
  });

  it("reads booleans, functions, or, not and brackets", () => {
    expect(passes("flag eq true", row)).toBe(true);
    expect(passes("contains(name,'o''nei')", row)).toBe(true);
    expect(passes("startswith(name, 'beta')", row)).toBe(false);
    expect(passes("endswith(name,'NEIL')", row)).toBe(true);
    expect(passes("(count eq 1 or count eq 5) and not (flag eq false)", row)).toBe(true);
    expect(passes("count eq 1 or count eq 2", row)).toBe(false);
  });

  it("refuses a filter it cannot read instead of ignoring it", () => {
    expect(() => passes("Microsoft.Dynamics.CRM.In(PropertyName='a',PropertyValues=['b'])", row)).toThrow(
      /cannot read the filter/,
    );
    expect(() => passes("count eq", row)).toThrow(/cannot read the filter/);
    expect(() => passes("(count eq 5", row)).toThrow(/cannot read the filter/);
    expect(() => passes("count has 5", row)).toThrow(/cannot read the filter/);
  });
});

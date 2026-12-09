import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { expectationsOf, type SchemaJson } from "../../dataverse/schema-json";

const full = JSON.parse(fs.readFileSync("test/fixtures/schema/full.json", "utf8")) as SchemaJson;

describe("pnpm test:dataverse expectations from dist/schema.json", () => {
  const expected = expectationsOf(full);

  it("expects every table with its primary, plain and lookup columns", () => {
    const request = expected.tables.find((t) => t.table === "ft_request");
    expect(request?.columns).toEqual(
      expect.arrayContaining(["ft_number", "ft_duedate", "ft_simulatorid", "ft_inspectorid"]),
    );
    expect(expected.tables.map((t) => t.table)).toEqual(["ft_finding", "ft_request", "ft_simulator"]);
  });

  it("expects the values of local, global and status choices", () => {
    const of = (column: string) =>
      expected.choices?.find((c) => c.table === "ft_request" && c.column === column)?.values;
    expect(of("ft_kind")).toEqual([123_450_000, 123_450_001]);
    expect(of("ft_priority")).toEqual([0, 5]);
    expect(of("ft_levels")).toEqual([123_450_000, 123_450_001, 123_450_003]);
    expect(of("statuscode")).toEqual([123_450_000, 123_450_001, 123_450_002]);
  });

  it("expects the many-to-many intersect tables", () => {
    expect(expected.relationships).toEqual([
      { schemaName: "ft_request_inspector" },
      { schemaName: "ft_simulator_twin" },
    ]);
  });
});

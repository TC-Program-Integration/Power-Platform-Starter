/**
 * kit:update and files the kit could not record before 2.6.7 (its walk skipped every release/ and site/ folder): such a
 * file, present in the project but not in its record, takes the new version; other unrecorded changes still conflict.
 */
import { describe, expect, it } from "vitest";
// @ts-expect-error: plain JavaScript module of the kit
import { plan } from "../../../tools/kit/plan.mjs";

describe("kit:update plan, files never recorded", () => {
  it("updates tools/release/ files a project has but never recorded", () => {
    const base = { "tools/kit.mjs": "k1" };
    const local = { "tools/kit.mjs": "k1", "tools/release/zip.mjs": "old" };
    const next = { "tools/kit.mjs": "k1", "tools/release/zip.mjs": "new" };
    expect(plan(base, local, next)).toContainEqual({ file: "tools/release/zip.mjs", action: "update" });
  });

  it("still reports a conflict for another unrecorded file, and on a first update", () => {
    const local = { "tools/other.mjs": "mine", "tools/release/zip.mjs": "old" };
    const next = { "tools/other.mjs": "kit", "tools/release/zip.mjs": "new" };
    expect(plan({ x: "1" }, local, next)).toContainEqual({ file: "tools/other.mjs", action: "conflict" });
    expect(plan({}, local, next)).toContainEqual({ file: "tools/release/zip.mjs", action: "conflict" });
  });
});

/**
 * The kit's file walk keeps kit code in folders named like an output folder: tools/release/ holds the zip writer the
 * deploy uses, so projects must receive it. Only the project root's release/ and site/ are outputs.
 */
import { describe, expect, it } from "vitest";
// @ts-expect-error: plain JavaScript module of the kit
import { kitFiles } from "../../../tools/kit/files.mjs";
// @ts-expect-error: plain JavaScript module of the kit
import { skipsDir } from "../../../tools/release/files.mjs";

describe("kit file walk", () => {
  it("keeps tools/release/ (kit code), and skips the root release/ and output folders anywhere", () => {
    const files = Object.keys(kitFiles(".", ["tools/"]) as Record<string, string>);
    expect(files).toContain("tools/release/zip.mjs");
    expect(files).toContain("tools/release/files.mjs");
    expect(skipsDir("release", true)).toBe(true);
    expect(skipsDir("release", false)).toBe(false);
    expect(skipsDir("node_modules", false)).toBe(true);
    expect(skipsDir("dist", false)).toBe(true);
  });
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

interface Image {
  from: string;
  file: string;
}
interface FeaturesModule {
  imagesOf: (dir: string) => Image[];
}
interface Resource {
  name: string;
  file: string;
  type: string;
}
interface ManifestModule {
  webResources: (listing: string[]) => Resource[];
}

/** tools/*.mjs are plain JavaScript; load them by URL so TypeScript does not need types for them. */
const load = async <T>(file: string) => (await import(/* @vite-ignore */ pathToFileURL(path.resolve(file)).href)) as T;

let dir = "";
afterEach(() => {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
  dir = "";
});

describe("a feature's images", () => {
  it("lists the images of images/ by name, and leaves out other files and folders", async () => {
    const { imagesOf } = await load<FeaturesModule>("tools/features.mjs");
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "feature-"));
    const images = path.join(dir, "images");
    fs.mkdirSync(path.join(images, "nested"), { recursive: true });
    for (const file of ["icon.svg", "Logo.PNG", "notes.txt"]) fs.writeFileSync(path.join(images, file), "x");
    expect(imagesOf(dir)).toEqual([
      { from: path.join(images, "icon.svg"), file: "icon.svg" },
      { from: path.join(images, "Logo.PNG"), file: "Logo.PNG" },
    ]);
  });

  it("has no images when the feature has no images/ folder", async () => {
    const { imagesOf } = await load<FeaturesModule>("tools/features.mjs");
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "feature-"));
    expect(imagesOf(dir)).toEqual([]);
  });

  it("gives each image its web resource type", async () => {
    const { webResources } = await load<ManifestModule>("tools/build/manifest.mjs");
    expect(webResources(["p_demo_icon.svg", "p_demo_logo.png", "p_demo_photo.jpeg"])).toEqual([
      { name: "p_demo_icon.svg", file: "dist/p_demo_icon.svg", type: "svg" },
      { name: "p_demo_logo.png", file: "dist/p_demo_logo.png", type: "png" },
      { name: "p_demo_photo.jpeg", file: "dist/p_demo_photo.jpeg", type: "jpg" },
    ]);
  });
});

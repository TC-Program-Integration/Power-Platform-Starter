import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Spawns git while pnpm check runs coverage and TypeScript checks concurrently on Windows.
vi.setConfig({ testTimeout: 60_000 });

interface Entry {
  name: string;
  data: Buffer;
}
interface ZipModule {
  crc32: (buffer: Buffer) => number;
  writeZip: (file: string, top: string, entries: Entry[]) => number;
}
interface FilesModule {
  projectFiles: (root: string) => string[];
}

/** The release tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
const load = async <T>(file: string) => (await import(/* @vite-ignore */ pathToFileURL(path.resolve(file)).href)) as T;

/** Reads a zip back through its central directory, inflating each file. */
function readZip(file: string): Entry[] {
  const zip = fs.readFileSync(file);
  const end = zip.length - 22;
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const entries: Entry[] = [];
  for (let i = 0; i < count; i++) {
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const offset = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    const dataStart = offset + 30 + zip.readUInt16LE(offset + 26);
    entries.push({ name, data: zlib.inflateRawSync(zip.subarray(dataStart, dataStart + size)) });
    at += 46 + nameLength;
  }
  return entries;
}

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "release-test-"));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("release zip", () => {
  it("computes the standard CRC-32", async () => {
    const { crc32 } = await load<ZipModule>("tools/release/zip.mjs");
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  });

  it("stores every file under the top folder, sorted, and reads back the same bytes", async () => {
    const { writeZip } = await load<ZipModule>("tools/release/zip.mjs");
    const file = path.join(root, "out", "demo.zip");
    const entries = [
      { name: "src/b.ts", data: Buffer.from("export const b = 2;\n".repeat(50)) },
      { name: "README.md", data: Buffer.from("# Démo\n") },
    ];
    expect(writeZip(file, "demo", entries)).toBe(2);
    const back = readZip(file);
    expect(back.map((entry) => entry.name)).toEqual(["demo/README.md", "demo/src/b.ts"]);
    expect(back[0]?.data.toString()).toBe("# Démo\n");
    expect(back[1]?.data.toString()).toBe("export const b = 2;\n".repeat(50));
  });
});

describe("release files", () => {
  const put = (relative: string) => {
    fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
    fs.writeFileSync(path.join(root, relative), "x");
  };

  it("without git, skips installed and generated folders", async () => {
    const { projectFiles } = await load<FilesModule>("tools/release/files.mjs");
    for (const file of ["package.json", "src/a.ts", "node_modules/x/i.js", "dist/p_/a.js", "flows/out/f.json", "x.log"])
      put(file);
    expect(projectFiles(root)).toEqual(["package.json", path.join("src", "a.ts")]);
  });

  it("with git, keeps tracked and new files and leaves out ignored ones", async () => {
    const { projectFiles } = await load<FilesModule>("tools/release/files.mjs");
    for (const file of ["package.json", "src/a.ts", "notes/local.txt", "src/new.ts"]) put(file);
    fs.writeFileSync(path.join(root, ".gitignore"), "notes/\n");
    const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "ignore" });
    git("init", "-q");
    git("add", "package.json", "src/a.ts", ".gitignore");
    expect(projectFiles(root)).toEqual([
      ".gitignore",
      "package.json",
      path.join("src", "a.ts"),
      path.join("src", "new.ts"),
    ]);
  });
});

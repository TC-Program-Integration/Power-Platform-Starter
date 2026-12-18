import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Writable } from "node:stream";

/** A command of the deploy plan (the fields the tests read). */
export interface Command {
  kind: string;
  label: string;
  file?: string;
  args?: string[];
  dir?: string;
  files?: string[];
  zipFile?: string;
}

/** The deploy tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
export const load = async <T>(file: string) =>
  (await import(/* @vite-ignore */ pathToFileURL(path.resolve(file)).href)) as T;

/** The deploy.config.json the tests write: every step configured. */
export const config = {
  cli: "C:/xtb/XrmToolBox.Cli.exe",
  connection: "dev-conn",
  solution: "MySol",
  app: "my_app",
  function: { dir: "function", resourceGroup: "rg", name: "fn" },
};

/** Makes an empty project folder in the OS temp folder. */
export const makeRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), "deploy-dev-test-"));

/** Writes a file under the project root, creating its folders. */
export function put(root: string, relative: string, text: string) {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), text);
}

/** A project with every step configured: schema/, flows/build-all.py, webresources.config.mjs and deploy.config.json. */
export function fullProject(root: string) {
  put(root, "schema/index.ts", "");
  put(root, "flows/build-all.py", "");
  put(root, "webresources.config.mjs", "export default {};");
  put(root, "deploy.config.json", JSON.stringify(config));
}

/** A git reader for a branch and `git status --porcelain` text; records every call in `calls`. */
export const gitStub =
  (branch: string, status = "", calls: string[][] = []) =>
  (args: string[]) => {
    calls.push(args);
    if (args[0] === "status") return status;
    if (args[0] === "tag") return "";
    if (args.includes("--abbrev-ref")) return `${branch}\n`;
    return "abc1234\n";
  };

/** A pac org who that reports a signed-in org. */
export const who = async () => ({ ok: true, output: "Connected to...\nUrl: https://org.example.crm.dynamics.com\n" });

/** An output stream that discards what is written. */
export const sink = () =>
  new Writable({
    write: (_chunk, _encoding, done) => {
      done();
    },
  });

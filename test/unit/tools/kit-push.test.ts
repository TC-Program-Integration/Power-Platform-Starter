import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

type Hashes = Record<string, string | null>;

/** The kit tools are plain JavaScript; load them by URL so TypeScript does not need types for them. */
const load = async <T>(file: string) => (await import(/* @vite-ignore */ pathToFileURL(path.resolve(file)).href)) as T;

let root: string;
const put = (relative: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), text);
};
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "kit-push-test-"));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe("kit push plan", () => {
  it("copies what only the project changed, and never overwrites what both sides changed", async () => {
    const { planPush } = await load<{
      planPush: (base: Hashes, local: Hashes, upstream: Hashes) => { file: string; action: string }[];
    }>("tools/kit/plan.mjs");
    const base = { same: "a", mine: "a", both: "a", deletedHere: "a", theirs: "a" };
    const local = { same: "a", mine: "x", fresh: "n", both: "x", theirs: "a" };
    const upstream = { same: "a", mine: "a", both: "y", theirs: "b" };
    const actions = planPush(base, local, upstream);
    expect(Object.fromEntries(actions.map((a) => [a.file, a.action]))).toEqual({
      both: "push-conflict",
      deletedHere: "push-deleted",
      fresh: "push-new",
      mine: "push",
    });
  });
});

describe("kit push hook", () => {
  /** A project whose src/core/a.ts changed since install, and a starter that still has the old one. */
  const setup = async (kitExtra: object) => {
    const { hashFile } = await load<{ hashFile: (file: string) => string }>("tools/kit/files.mjs");
    put("starter/kit.json", "{}");
    put("starter/src/core/a.ts", "old");
    put("app/src/core/a.ts", "new");
    const files = { "src/core/a.ts": hashFile(path.join(root, "starter/src/core/a.ts")) };
    put("app/kit.json", JSON.stringify({ include: ["src/core/"], exclude: [], files, ...kitExtra }));
  };
  /** Runs the hook in the project and returns what the starter's file holds afterwards. */
  const hook = async (env: Record<string, string>) => {
    const { runHook } = await load<{ runHook: (dir: string, env: Record<string, string>) => void }>(
      "tools/kit/push.mjs",
    );
    runHook(path.join(root, "app"), env);
    return fs.readFileSync(path.join(root, "starter/src/core/a.ts"), "utf8");
  };

  it("only lists the changes by default, and copies them with autopush", async () => {
    await setup({ starter: "../starter" });
    expect(await hook({})).toBe("old");
    expect(await hook({ KIT_AUTOPUSH: "1" })).toBe("new");
  });

  it('with autopush "pr" puts the change on a branch of the starter\'s repo, not on main', async () => {
    const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
    Object.assign(process.env, {
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@t",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@t",
    });
    await setup({ autopush: "pr", starterRepo: path.join(root, "bare.git") });
    git(root, "init", "--bare", "-b", "main", "bare.git");
    git(path.join(root, "starter"), "init", "-b", "main");
    git(path.join(root, "starter"), "add", "-A");
    git(path.join(root, "starter"), "commit", "-m", "seed");
    git(path.join(root, "starter"), "push", path.join(root, "bare.git"), "main");
    expect(await hook({})).toBe("old");
    const bare = path.join(root, "bare.git");
    expect(git(bare, "show", "kit-push/app:src/core/a.ts")).toBe("new");
    expect(git(bare, "show", "main:src/core/a.ts")).toBe("old");
  }, 60_000);

  it("does nothing without a starter checkout", async () => {
    await setup({});
    expect(await hook({ KIT_AUTOPUSH: "1" })).toBe("old");
    expect(await hook({ KIT_STARTER: "../missing", KIT_AUTOPUSH: "1" })).toBe("old");
  });
});

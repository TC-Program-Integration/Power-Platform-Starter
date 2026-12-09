/**
 * `pnpm kit:push --pr`: instead of writing into a local starter checkout, put the project's kit
 * changes on a branch of the starter's git repository and open a pull request, so the starter's
 * owners review them. A fresh shallow clone in a temp folder is used; nothing local is touched.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runPush } from "./push.mjs";

const run = (cwd, command, args) => execFileSync(command, args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();

/** The one branch a project's kit pushes use, so a new push updates the open pull request. */
export const prBranch = (projectDir) => `kit-push/${path.basename(path.resolve(projectDir))}`;

/**
 * Pushes the project's kit changes to `repo` (a git URL or path) on `prBranch`, and opens a pull
 * request with the GitHub CLI when it is installed. With `dryRun` only lists what would be pushed.
 * A file the starter also changed is left out (`kit:update` first, then push again).
 */
export function runPushPr(projectDir, kit, repo, dryRun) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "kit-pr-"));
  try {
    run(work, "git", ["clone", "--depth", "1", repo, "starter"]);
    const clone = path.join(work, "starter");
    const pushes = runPush(projectDir, kit, clone, dryRun);
    if (dryRun) return pushes;
    for (const { file, action } of pushes) {
      if (action === "push-conflict") fs.rmSync(path.join(clone, `${file}.push-new`), { force: true });
    }
    run(clone, "git", ["add", "-A"]);
    if (!run(clone, "git", ["status", "--porcelain"])) {
      console.log("kit: nothing to put on a pull request.");
      return pushes;
    }
    const name = path.basename(path.resolve(projectDir));
    const branch = prBranch(projectDir);
    run(clone, "git", ["checkout", "-b", branch]);
    run(clone, "git", ["commit", "-m", `Kit: changes made in ${name}`]);
    run(clone, "git", ["push", "--force", "origin", branch]);
    console.log(`kit: pushed branch ${branch} to ${repo}`);
    openPullRequest(clone, branch, name);
    return pushes;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Opens the pull request with `gh`; says what to do by hand when `gh` is missing or one is open. */
function openPullRequest(clone, branch, name) {
  const body = `Kit files changed in ${name}, pushed by \`pnpm kit:push --pr\`. Review, run \`pnpm check\`, merge, release.`;
  try {
    const url = run(clone, "gh", [
      "pr",
      "create",
      "--head",
      branch,
      "--title",
      `Kit: changes made in ${name}`,
      "--body",
      body,
    ]);
    console.log(`kit: pull request ${url}`);
  } catch (error) {
    const text = `${error.stderr ?? ""}${error.message}`;
    console.log(
      /already exists/.test(text)
        ? `kit: the open pull request for ${branch} was updated.`
        : `kit: open the pull request for ${branch} on the starter's GitHub page (the gh CLI did not do it).`,
    );
  }
}

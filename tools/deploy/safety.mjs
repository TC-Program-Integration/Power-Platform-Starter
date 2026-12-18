/**
 * The checks before a deploy: the git state (clean tree, branch), the target org that pac reports,
 * and the confirmation question. Git is passed in as a reader so the checks can be tested.
 */
import readline from "node:readline/promises";
import { runPac } from "../pac.mjs";

/** How many uncommitted files the refusal lists before it says "and more". */
const listedFiles = 10;

/**
 * Reads the branch, the short commit and the uncommitted files.
 * @param {(args: string[]) => string} git runs git with these arguments and returns its output (throws on failure)
 * @returns {{ branch: string, sha: string, dirtyFiles: string[] }}
 */
export function readGitState(git) {
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]).trim();
  const sha = git(["rev-parse", "--short", "HEAD"]).trim();
  const dirtyFiles = git(["status", "--porcelain"])
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "");
  return { branch, sha, dirtyFiles };
}

/**
 * Why the deploy must not run, one sentence per reason; empty when it may. A dirty tree is always
 * refused (the deploy must match a commit). A branch other than main is refused unless allowBranch.
 * @param {{ branch: string, dirtyFiles: string[] }} state
 * @param {{ allowBranch: boolean }} options
 * @returns {string[]}
 */
export function refusals(state, { allowBranch }) {
  const reasons = [];
  if (state.dirtyFiles.length) {
    const shown = state.dirtyFiles.slice(0, listedFiles).map((line) => `    ${line}`);
    const more =
      state.dirtyFiles.length > listedFiles ? [`    ... and ${state.dirtyFiles.length - listedFiles} more`] : [];
    reasons.push(
      [
        "the git tree has uncommitted changes (commit them first; a deploy must match a commit):",
        ...shown,
        ...more,
      ].join("\n"),
    );
  }
  if (state.branch !== "main" && !allowBranch)
    reasons.push(`the branch is "${state.branch}", not main (pass --allow-branch to deploy from it anyway)`);
  return reasons;
}

/**
 * The target org from `pac org who` output: its Url line, else the "Connected to..." line, else the first line.
 * @param {string} output pac's text
 * @returns {string}
 */
export function orgFromPac(output) {
  const url = /^\s*Url\s*:\s*(\S+)/im.exec(output)?.[1];
  if (url) return url;
  const connected = /Connected to\.\.\.\s*(.+)/.exec(output)?.[1]?.trim();
  if (connected) return connected;
  return (
    output
      .split(/\r?\n/)
      .find((line) => line.trim() !== "")
      ?.trim() ?? "(unknown org)"
  );
}

/**
 * Asks pac which org it is signed in to.
 * @param {() => Promise<{ ok: boolean, output: string }>} [who] pac org who (tools/pac.mjs by default)
 * @returns {Promise<{ ok: boolean, org: string, output: string }>}
 */
export async function readOrg(who = () => runPac(["org", "who"])) {
  try {
    const result = await who();
    return { ok: result.ok, org: result.ok ? orgFromPac(result.output) : "", output: result.output };
  } catch (error) {
    const output = error instanceof Error ? error.message : String(error);
    return { ok: false, org: "", output };
  }
}

/**
 * Asks a yes/no question on the terminal. Anything but "y" or "yes" is no, and so is a closed stdin.
 * @param {string} question the question, without the answer hint
 * @param {{ input: NodeJS.ReadableStream, output: NodeJS.WritableStream }} streams
 * @returns {Promise<boolean>}
 */
export async function askYes(question, { input, output }) {
  const rl = readline.createInterface({ input, output });
  try {
    const answer = await rl.question(`${question} (y/N) `).catch(() => "");
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

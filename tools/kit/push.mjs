/**
 * `pnpm kit:push` and the git hook behind it: copy the kit files a project changed into a starter
 * checkout. Nothing is committed, and a file the starter changed too is never overwritten.
 */
import fs from "node:fs";
import path from "node:path";
import { hashFile, kitFiles, readKit } from "./files.mjs";
import { describePush, planPush } from "./plan.mjs";
import { runPushPr } from "./pr.mjs";

/**
 * Pushes (or, with `dryRun`, only lists) the project's kit changes into `target`; prints one line
 * per file and a summary, and returns the actions.
 */
export function runPush(projectDir, kit, target, dryRun) {
  const local = kitFiles(projectDir, kit.include, kit.exclude);
  const upstream = Object.fromEntries(
    [...new Set([...Object.keys(local), ...Object.keys(kit.files)])].map((f) => [f, hashFile(path.join(target, f))]),
  );
  const pushes = planPush(kit.files, local, upstream);
  for (const { file, action } of pushes) {
    console.log(`  ${action.padEnd(13)} ${file}${action === "push-conflict" ? " (see .push-new)" : ""}`);
    if (dryRun || action === "push-deleted") continue;
    const to = path.join(target, file) + (action === "push-conflict" ? ".push-new" : "");
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(projectDir, file), to);
  }
  for (const [name, text] of Object.entries(describePush)) {
    const count = pushes.filter((a) => a.action === name).length;
    if (count) console.log(`${count} ${text}`);
  }
  console.log(
    pushes.length
      ? `\n${dryRun ? "Dry run: nothing was written. " : ""}Review the starter's git diff, run pnpm check there, commit and release, then pnpm kit:update here.`
      : "\nNothing to push: the starter has every kit change made here.",
  );
  return pushes;
}

/** The starter's git URL: env KIT_STARTER_REPO, else kit.json "starterRepo"; undefined when unset. */
export const starterRepo = (kit, env = process.env) => env.KIT_STARTER_REPO ?? kit?.starterRepo;

/**
 * The git pre-push hook. The mode is env KIT_AUTOPUSH, else kit.json "autopush":
 *   "pr"        push the kit changes to a branch of the starter's repo and open a pull request
 *   1 / true    copy them into the local starter checkout (env KIT_STARTER, else kit.json "starter")
 *   (unset)     only list what the starter lacks
 * It never fails a push, and is silent when there is nothing to talk to (CI, another machine).
 */
export function runHook(projectDir, env = process.env) {
  const kit = readKit(projectDir);
  if (!kit?.files) return;
  const mode = String(env.KIT_AUTOPUSH ?? kit.autopush ?? "");
  const repo = starterRepo(kit, env);
  if (mode === "pr" && repo) {
    console.log(`kit: sending shared files to a pull request on ${repo}`);
    runPushPr(projectDir, kit, repo, false);
    return;
  }
  const starter = env.KIT_STARTER ?? kit.starter;
  if (!starter) return;
  const target = path.resolve(projectDir, starter);
  if (!fs.existsSync(path.join(target, "kit.json"))) return;
  const copy = mode === "1" || mode === "true";
  console.log(`kit: ${copy ? "copying" : "checking"} shared files against ${target}`);
  runPush(projectDir, kit, target, !copy);
}

/**
 * `pnpm kit:doctor`: inspects kit tracking health, starter branch/cleanliness,
 * pending pull requests and workspace alignment.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { hashFile, kitFiles, pendingMerges, readKit } from "./files.mjs";
import { starterRepo } from "./push.mjs";

const run = (cwd, command, args) => {
  try {
    return execFileSync(command, args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();
  } catch {
    return null;
  }
};

/** Finds the local starter checkout if present. */
export function findStarter(projectDir, kit, env = process.env) {
  const candidates = [
    env.KIT_STARTER,
    kit?.starter,
    path.resolve(projectDir, "..", "Power-Platform-Starter"),
    path.resolve(projectDir, "..", "pp-starter-react"),
  ].filter(Boolean);
  for (const dir of candidates) {
    const candidate = path.resolve(projectDir, dir);
    if (fs.existsSync(path.join(candidate, "kit.json")) && path.resolve(candidate) !== path.resolve(projectDir)) {
      return candidate;
    }
  }
  return null;
}

/** Diagnoses the kit setup, starter alignment and project changes. Returns issues array. */
export function diagnose(projectDir, env = process.env) {
  const kit = readKit(projectDir);
  const issues = [];
  const log = (sym, text) => console.log(`  ${sym} ${text}`);

  console.log(`\nKit Doctor: ${path.basename(path.resolve(projectDir))}`);

  // 1. Kit configuration
  console.log("\n[Kit configuration]");
  if (!kit) {
    log("x", "No kit.json found: run 'pnpm kit:update <starter folder>' to start tracking.");
    return ["no-kit"];
  }
  if (!kit.files) {
    const files = kitFiles(projectDir, kit.include ?? [], kit.exclude ?? []);
    log("✓", `This project is the kit source (${Object.keys(files).length} kit files).`);
    return [];
  }
  if (kit.source === path.basename(path.resolve(projectDir))) {
    log("x", `kit.json 'source' points to this project itself (${kit.source}), not the starter!`);
    issues.push("self-source");
  } else {
    log("✓", `Tracks kit ${kit.version ?? "?"} from ${kit.source} (${Object.keys(kit.files).length} files)`);
  }

  const merges = pendingMerges(projectDir, kit.include ?? []);
  if (merges.length) {
    log("!", `${merges.length} unmerged .kit-new file(s) waiting:`);
    for (const m of merges) log(" ", m);
    issues.push("pending-merges");
  } else {
    log("✓", "No pending .kit-new merge files");
  }

  // 2. Starter alignment
  console.log("\n[Starter alignment]");
  const starter = findStarter(projectDir, kit, env);
  if (starter) {
    log("✓", `Starter found at ${starter}`);
    const starterPkg = fs.existsSync(path.join(starter, "package.json"))
      ? JSON.parse(fs.readFileSync(path.join(starter, "package.json"), "utf8"))
      : null;
    if (starterPkg?.version && starterPkg.version !== kit.version) {
      log(
        "!",
        `Newer kit available: ${starterPkg.version} (installed: ${kit.version}). Run 'pnpm kit:update ${starter}'`,
      );
      issues.push("starter-version");
    }
    if (fs.existsSync(path.join(starter, ".git"))) {
      const branch = run(starter, "git", ["branch", "--show-current"]);
      if (branch && branch !== "main") {
        log("!", `Starter is on branch '${branch}', not 'main'. Updates will read from this branch!`);
        issues.push("starter-branch");
      } else if (branch) {
        log("✓", "Starter is on branch 'main'");
      }
      const dirty = run(starter, "git", ["status", "--porcelain"]);
      if (dirty) {
        log("!", "Starter has uncommitted changes in its working tree.");
        issues.push("starter-dirty");
      } else {
        log("✓", "Starter working tree is clean");
      }
      const behind = run(starter, "git", ["rev-list", "HEAD..origin/main", "--count"]);
      if (behind && Number(behind) > 0) {
        log("!", `Starter local 'main' is ${behind} commit(s) behind origin/main (run 'git pull' in starter).`);
        issues.push("starter-behind");
      }
    }
  } else {
    log("?", "No local starter checkout found next to project.");
    const repo = starterRepo(kit, env);
    if (repo) log("✓", `Remote starter repo configured: ${repo}`);
  }

  // 3. Project kit changes
  console.log("\n[Project kit changes]");
  const changed = Object.entries(kit.files).filter(([file, hash]) => hashFile(path.join(projectDir, file)) !== hash);
  if (changed.length) {
    log("✓", `${changed.length} kit file(s) differ from installed kit:`);
    for (const [file] of changed)
      log(" ", `${fs.existsSync(path.join(projectDir, file)) ? "changed" : "deleted"}  ${file}`);
  } else {
    log("✓", "All installed kit files match kit.json.");
  }

  // 4. Workspace & tooling
  console.log("\n[Workspace & tooling]");
  const ws = "pnpm-workspace.yaml";
  if (starter && fs.existsSync(path.join(starter, ws)) && fs.existsSync(path.join(projectDir, ws))) {
    if (hashFile(path.join(projectDir, ws)) !== hashFile(path.join(starter, ws))) {
      log("!", `${ws} differs from starter (run 'pnpm kit:update ${starter}').`);
      issues.push("workspace-mismatch");
    } else {
      log("✓", `${ws} matches starter`);
    }
  }

  const errors = issues.filter((i) => ["no-kit", "self-source", "pending-merges"].includes(i));
  if (issues.length) {
    console.log(`\nDoctor found ${issues.length} item(s) to check.`);
  } else {
    console.log("\nDoctor: all kit checks look good!");
  }
  return errors;
}

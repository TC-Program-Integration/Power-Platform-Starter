/**
 * The rules of the upgrade check (upgrade-check.mjs), without git, pnpm or the file system, so they
 * can be unit-tested on their own.
 */

/** The first tag of `git tag --sort=-v:refname --list "v*"` (highest first); null when there is none. */
export function previousTag(output) {
  return (
    output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean) ?? null
  );
}

/**
 * Whether the output of `kit.mjs update` reports a conflict: a file both the project and the starter
 * changed. Each file is printed as "  <action> <file>", so only that line shape counts ("push-conflict"
 * and a path that merely contains "conflict" do not).
 */
export function reportsConflict(output) {
  return /^\s+conflict\s/m.test(output);
}

/** Whether a file name is the <file>.kit-new copy that an update leaves for a conflict. */
export const isKitNew = (fileName) => fileName.endsWith(".kit-new");

/**
 * What is wrong with a project's kit.json after an update, as a project records it: "files" present
 * and "packageJson" absent (only the starter has it). Null when the record is right.
 */
export function recordProblem(kit) {
  if (!kit.files) return 'kit.json has no "files": the kit was not recorded';
  if (kit.packageJson) return 'kit.json has "packageJson": that is the starter, not a project';
  return null;
}

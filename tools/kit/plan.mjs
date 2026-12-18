/**
 * What `pnpm kit:update` does to each file, worked out before anything is written.
 *
 *   base   the kit files as installed last time (project kit.json "files"); {} on the first update
 *   local  the project's files now
 *   next   the kit's files in the new version
 *
 * A file the project did not change takes the new version; a file it changed keeps its change,
 * and when the kit changed it too, the new version is written next to it as <file>.kit-new.
 */
/**
 * A kit file that a project could not have recorded before 2.6.7: the kit's walk skipped every folder named release or
 * site, not only the root's, so files such as tools/release/zip.mjs were in projects but never in their record. Such a
 * file takes the new version instead of being reported as changed by the project.
 */
const neverRecorded = (file) => /^[^/]+\/(?:[^/]+\/)*(?:release|site)\//.test(file);

export function plan(base, local, next, exclude = [], isExcluded = () => false) {
  const actions = [];
  for (const [file, nextHash] of Object.entries(next)) {
    if (isExcluded(exclude, file)) continue;
    const baseHash = base[file] ?? null;
    const localHash = local[file] ?? null;
    if (localHash === nextHash) actions.push({ file, action: "same" });
    else if (localHash === null && baseHash === null) actions.push({ file, action: "add" });
    else if (localHash === null) actions.push({ file, action: "keep-deleted" });
    else if (localHash === baseHash) actions.push({ file, action: "update" });
    else if (baseHash === null && Object.keys(base).length > 0 && neverRecorded(file))
      actions.push({ file, action: "update" });
    else if (nextHash === baseHash) actions.push({ file, action: "keep" });
    else actions.push({ file, action: "conflict" });
  }
  for (const file of Object.keys(base)) {
    if (file in next || isExcluded(exclude, file)) continue;
    const localHash = local[file] ?? null;
    if (localHash === null) continue;
    actions.push({ file, action: localHash === base[file] ? "remove" : "keep-removed" });
  }
  return actions.sort((a, b) => a.file.localeCompare(b.file));
}

/**
 * What `pnpm kit:push` does to each file, worked out before anything is written. The mirror of
 * `plan`: the project is the newer side, the starter the one receiving.
 *
 *   base      the kit files as installed last time (project kit.json "files")
 *   local     the project's kit files now
 *   upstream  the starter's files now
 *
 * A file only the project changed is copied to the starter; one both sides changed is not
 * overwritten (the project's version goes next to the starter's as <file>.push-new).
 */
export function planPush(base, local, upstream) {
  const actions = [];
  for (const [file, localHash] of Object.entries(local)) {
    const baseHash = base[file] ?? null;
    const upstreamHash = upstream[file] ?? null;
    if (localHash === upstreamHash || localHash === baseHash) continue;
    if (upstreamHash === baseHash) actions.push({ file, action: upstreamHash === null ? "push-new" : "push" });
    else actions.push({ file, action: "push-conflict" });
  }
  for (const file of Object.keys(base)) if (!(file in local)) actions.push({ file, action: "push-deleted" });
  return actions.sort((a, b) => a.file.localeCompare(b.file));
}

/** One line per push action, for the summary. */
export const describePush = {
  push: "changed here, copied to the starter",
  "push-new": "new here, copied to the starter",
  "push-conflict":
    "changed here AND in the starter: starter kept, yours in <file>.push-new; merge them there, then delete it",
  "push-deleted": "deleted here: not deleted in the starter (do that by hand if you mean it)",
};

/** One line per action that changes something or needs a person, for the summary. */
export const describe = {
  add: "new in the kit, added",
  update: "updated",
  keep: "changed here, kit unchanged: kept yours",
  conflict: "changed here AND in the kit: yours kept, kit version in <file>.kit-new; merge them, then delete it",
  remove: "removed from the kit, deleted",
  "keep-removed": "removed from the kit but changed here: kept",
  "keep-deleted": "deleted here: left deleted (add it to exclude in kit.json to stop this note)",
};

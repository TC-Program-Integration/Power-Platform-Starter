import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// A git hook (pre-push runs pnpm check) passes GIT_DIR and its kin, and in a worktree they point at the real
// repository: a test's git init or commit in a temporary folder would then change the project's own repository.
// Removing them makes every git command of the tests act on the folder it runs in.
for (const name of [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_COMMON_DIR",
  "GIT_OBJECT_DIRECTORY",
  "GIT_PREFIX",
]) {
  Reflect.deleteProperty(process.env, name);
}

// jsdom has no layout and no elementFromPoint, which a calendar library asks on every mouse press anywhere in the page.
if (typeof document !== "undefined" && !("elementFromPoint" in document)) {
  Object.defineProperty(document, "elementFromPoint", { value: () => null, configurable: true });
}

// Under full-suite CPU load on Windows, Testing Library's 1 s async default can time out even when Vitest allows 15 s.
configure({ asyncUtilTimeout: 5_000 });

// Unmount what a test rendered, so the next one starts on an empty document.
afterEach(() => {
  cleanup();
});

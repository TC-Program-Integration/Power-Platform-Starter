/**
 * The local tag a successful deploy leaves behind, so the next deploy can say what changed since.
 * Tags are lightweight and stay local: nothing pushes them.
 */

/**
 * The tag name for a deploy at `now`, in local time: deployed/dev/yyyy-mm-dd-HHMM.
 * @param {Date} [now] the time of the deploy
 * @returns {string}
 */
export function deployTagName(now = new Date()) {
  const two = (value) => String(value).padStart(2, "0");
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  return `deployed/dev/${day}-${two(now.getHours())}${two(now.getMinutes())}`;
}

/**
 * Creates the lightweight tag on the current commit.
 * @param {string} name the tag name
 * @param {(args: string[]) => string} git runs git (throws on failure)
 * @returns {{ ok: boolean, message: string }} message says why it failed, when it did
 */
export function createDeployTag(name, git) {
  try {
    git(["tag", name]);
    return { ok: true, message: "" };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

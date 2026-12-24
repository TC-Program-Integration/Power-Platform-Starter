/**
 * Runs FetchXML through the Power Platform CLI (pac org fetch), using the pac auth profile
 * you are signed in with. Shared by `pnpm dv:q`, the Dataverse checks (`pnpm test:dataverse`) and your own scripts.
 * Nothing here handles credentials.
 *
 * Each pac call takes a few seconds, so callers run several at once with `pacLimit`
 * (PAC_CONCURRENCY, default 6). Set PAC_CONCURRENCY=1 to run them one at a time.
 */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** pac lines that are not output: its banner, and the "Connected as / to" lines some profiles print first. */
const banner =
  /^(Microsoft PowerPlatform CLI|Version:|Online documentation:|Feedback, Suggestions, Issues:|Connected as |Connected to\.\.\.)/;
/** Errors from two pac processes touching the same local files at once; worth one retry. */
const transient = /being used by another process|cannot access the file|is locked/i;

/** Cleans FetchXML: drops comments and line breaks, and turns `top` into `count` (pac pages itself). */
export function normalizeFetchXml(text) {
  let fetchXml = text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s*\r?\n\s*/g, " ")
    .trim();
  if (/<fetch\b[^>]*\btop=/.test(fetchXml)) {
    fetchXml = fetchXml.replace(/(<fetch\b[^>]*?)\btop=/, "$1count=");
  }
  return fetchXml;
}

/** Runs at most `concurrency` tasks at a time: `const limit = createLimit(4); await limit(() => …)`. */
export function createLimit(concurrency) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= concurrency || queue.length === 0) return;
    active++;
    const { task, resolve, reject } = queue.shift();
    task()
      .then(resolve, reject)
      .finally(() => {
        active--;
        next();
      });
  };
  return (task) =>
    new Promise((resolve, reject) => {
      queue.push({ task, resolve, reject });
      next();
    });
}

/** Shared limit for all pac calls in this process. */
export const pacLimit = createLimit(Math.max(1, Number(process.env.PAC_CONCURRENCY) || 6));

/**
 * Starts pac and collects its output. On Windows pac may be a .cmd launcher, which needs a
 * shell; the command is then passed as one quoted string rather than an argument list.
 */
function spawnPac(args, useShell = false) {
  return new Promise((resolve) => {
    const child = useShell
      ? spawn(["pac", ...args.map((a) => (/[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a))].join(" "), {
          shell: true,
        })
      : spawn("pac", args);
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", (error) => resolve({ error }));
    child.on("close", (status) => resolve({ status, output }));
  });
}

async function startPac(args) {
  const result = await spawnPac(args);
  if (result.error && process.platform === "win32") return spawnPac(args, true);
  return result;
}

/** Runs a pac command and returns { ok, status, output } without pac's banner lines. */
export async function runPac(args, attempt = 1) {
  const result = await pacLimit(() => startPac(args));
  if (result.error) {
    const error = new Error(
      result.error.code === "ENOENT"
        ? "pac was not found. Install the Power Platform CLI (see https://tc-program-integration.github.io/docs/internal/guide/2-set-up/01-install/) and open a new terminal."
        : `pac could not be started: ${result.error.message}`,
    );
    error.code = result.error.code;
    throw error;
  }
  const output = result.output
    .split(/\r?\n/)
    .filter((line) => !banner.test(line.trim()))
    .join("\n")
    .trim();
  // pac prints "Error: …" for a failed query; also trust the exit code.
  const ok = result.status === 0 && !/^Error:/m.test(output);
  if (!ok && attempt < 3 && transient.test(output)) {
    await new Promise((r) => setTimeout(r, 500 * attempt));
    return runPac(args, attempt + 1);
  }
  return { ok, status: result.status, output };
}

/**
 * Runs a FetchXML query. Returns { ok, output, fetchXml }; `output` is pac's text table or
 * its error message.
 */
export async function pacFetch(text, { environment } = {}) {
  const fetchXml = normalizeFetchXml(text);
  // The query goes through its own temp file so no shell quoting can mangle it.
  const queryFile = path.join(os.tmpdir(), `pac-query-${randomUUID()}.xml`);
  fs.writeFileSync(queryFile, fetchXml);
  try {
    const args = ["org", "fetch", "--xmlFile", queryFile];
    if (environment) args.push("--environment", environment);
    return { ...(await runPac(args)), fetchXml };
  } finally {
    fs.rmSync(queryFile, { force: true });
  }
}

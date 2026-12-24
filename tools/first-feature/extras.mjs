/** The checks for the parts of the exercise beyond the feature folder: the kit component and the alert flow. */
import fs from "node:fs";
import path from "node:path";
import { check, codeLines, read } from "./shared.mjs";

/**
 * The component of the exercise: CharCounter, in the feature's page/char-counter/ folder (a component one feature
 * needs stays in that feature; a shared one goes to the power-kit repository), used by the page, tested.
 */
export function componentChecks(root, feature) {
  const pageDir = path.join(feature, "page");
  const name = path.basename(feature);
  const pageFiles = fs.existsSync(pageDir) ? fs.readdirSync(pageDir).filter((file) => file.endsWith(".tsx")) : [];
  const used = pageFiles.some((file) => (read(path.join(pageDir, file)) ?? "").includes("<CharCounter"));
  const testFile = `test/unit/${name}-char-counter.test.tsx`;
  return [
    check(
      `src/features/${name}/page/char-counter/CharCounter.tsx exists`,
      fs.existsSync(path.join(pageDir, "char-counter", "CharCounter.tsx")),
      "see https://tc-program-integration.github.io/docs/internal/guide/4-build/add-a-ui-component/",
    ),
    check("the page uses <CharCounter />", used, "show it under the notes field"),
    check("CharCounter has its own test", fs.existsSync(path.join(root, testFile)), testFile),
  ];
}

/** All the Python of a flow folder, joined (a flow may be split into modules). */
function flowSource(folder) {
  if (!fs.existsSync(folder)) return null;
  const files = fs.readdirSync(folder, { recursive: true }).filter((file) => String(file).endsWith(".py"));
  return files.map((file) => read(path.join(folder, String(file)))).join("\n");
}

/** The alert flow of the exercise: flows/callback-alert/, and its tests. */
export function flowChecks(root, table) {
  const source = flowSource(path.join(root, "flows", "callback-alert"));
  const code = source === null ? null : codeLines(source).join("\n");
  const has = (text) => code !== null && code.includes(text);
  const getItems = (code?.match(/\bGetItem\b/g) ?? []).length;
  const readsBoth = getItems >= 2 || (has("GetItem") && has("contacts") && has("systemusers"));
  const tests = read(path.join(root, "flows", "tests", "test_callback_alert.py"));
  return [
    check(
      "flows/callback-alert/flow.py exists",
      source !== null && fs.existsSync(path.join(root, "flows", "callback-alert", "flow.py")),
      "copy a flow from flows/examples/ and change it",
    ),
    check(
      "the flow starts when a row of your table is added",
      has("dataverse_trigger(") && table !== null && has(table),
      `use dataverse_trigger with ${table ?? "your table"} (or pass --table <name>)`,
    ),
    check(
      "the trigger itself filters on the priority",
      has("filter_expression"),
      "the filter belongs in the trigger, not in a condition",
    ),
    check("the flow reads the contact and its owner", readsBoth, "two Dataverse GetItem actions"),
    check(
      "the flow sends an email",
      has("SendEmailV2") || has("send_email("),
      "an Outlook email: send_email(...), or connector(...) with SendEmailV2",
    ),
    check(
      "the flow fails with NoOwnerEmail when the owner has no email",
      has("NoOwnerEmail") && (has("terminate_failed(") || has("Terminate")),
      'use terminate_failed("NoOwnerEmail", ...) when the owner has no email address',
    ),
    check(
      "the flow handles failure with try_catch or catch",
      has("try_catch(") || has("catch("),
      "see the intake-webhook example",
    ),
    check(
      "the flow is more than a few lines",
      source !== null && codeLines(source).length >= 25,
      "write the whole flow described in the brief",
    ),
    check(
      "flows/tests/test_callback_alert.py has at least 5 tests",
      tests !== null && (tests.match(/^\s*def test_/gm) ?? []).length >= 5,
      "test the trigger, the order, the email and the failure path",
    ),
  ];
}

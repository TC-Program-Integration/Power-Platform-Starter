/**
 * What `pnpm build` produces. Each feature in src/features/<name>/ becomes up to four web
 * resources, named "<prefix>_/<name>/<file>" (dashes in <name> become underscores):
 *
 *   command/index.ts → command.js   command library; functions on the global <PascalName>
 *   page/index.tsx   → page.js      page script (React, bundled in)
 *   page/page.html   → page.html    page (opened with Xrm.Navigation.navigateTo)
 *   page/page.css    → page.css
 *
 * Files a feature does not have are skipped. `pnpm new:feature <name>` adds the feature here.
 *
 * `buttons` (optional): the command bar button that opens a feature, created by the Command
 * Buttons tool in XrmToolBox from dist/deploy.json. label and table are required; location is
 * "form" (default) or "grid"; function is the exported function to run (default "open").
 * A list of buttons puts the same command on several tables.
 */
export default {
  /** Publisher customization prefix of the solution the web resources go in. */
  prefix: "pidev",
  features: ["quick-task"],
  buttons: {
    "quick-task": { label: "Quick task", labelFr: "Tâche rapide", table: "account" },
  },
};

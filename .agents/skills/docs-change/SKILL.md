---
name: docs-change
description: Write or update a page in the public docs site (TC-Program-Integration/docs, Astro Starlight, English and French). Use whenever a command, setting, flow, page or behaviour changes (its reference page changes in the same piece of work), or when asked to document something.
---

# Change the docs

The docs are one public site: TC-Program-Integration/docs, local folder `../docs`, published to GitHub Pages by its
own workflow when `main` changes (https://tc-program-integration.github.io/docs/). Under `src/content/docs/`:
`internal/guide/` (the shared guide), `internal/<project>/` (for example `internal/nsep/`, `internal/tan-bdn/`),
`tools/` (power-kit, power-flowkit, the XrmToolBox plugins and CLI), and `fr/` with the same paths in French.

## Rules

- **Public.** Never write environment URLs, org names, GUIDs, resource group or app names, work order or ticket
  numbers, SharePoint sites, people's names, emails, keys or tokens. Say "the dev environment", "the lead", "the
  Function app". Internal detail belongs in the project's private `notes/`.
- A page exists in English and French (`fr/` mirror). French text names programs by their French acronyms where one
  exists (NSEP is PNES).
- A new page is added to its topic in `sidebar.mjs`. Use `:::note` and `:::caution` for boxes. Link with relative
  paths that `pnpm check` can validate.
- Reference pages (`internal/guide/8-reference/`, and `tools/` for the libraries) describe every command, setting and function: a change to one updates its
  row in the same piece of work.
- Write plainly: short sentences, the reader's task first, no marketing words.

## Steps

1. `git switch main && git pull`, then a branch.
2. Edit the English page and its French mirror.
3. `pnpm check` in `../docs` (builds every page and validates every internal link and anchor). It must end with
   "All internal links are valid" and "Complete!".
4. Commit, push, pull request. The `build` check must pass; `deploy` runs only on `main`.
5. Merge; the site updates in a few minutes.

## Where things are documented

Paths are under `src/content/docs/` (French: the same under `fr/`).

| Subject | Page |
| --- | --- |
| Rules and conventions | `internal/guide/8-reference/project/conventions.md` |
| Commands (`pnpm ...`) | `internal/guide/8-reference/project/commands.md` |
| Core and UI components (overview) | `internal/guide/8-reference/web-resources/core-and-ui-components.md` |
| power-kit API, components, theming | `tools/libraries/power-kit/` |
| flowkit | `tools/libraries/power-flowkit/` |
| XrmToolBox plugins and CLI | `tools/plugins/`, `tools/xrmtoolbox-cli/` |
| Kit changes | `internal/guide/7-maintain/change-the-power-kit.md`, `update-the-kit.md` |
| Deploying | `internal/guide/6-ship/deploy.md` and its sub-pages |
| Access and security | `internal/guide/9-help/access-and-security.md` |
| Troubleshooting | `internal/guide/9-help/troubleshooting.md` |

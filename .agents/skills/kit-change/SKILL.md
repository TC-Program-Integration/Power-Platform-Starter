---
name: kit-change
description: Change, release and roll out the shared kit - the power-kit npm package (@core, @ui, @schema-dsl), the power-flowkit PyPI package (flowkit), or a kit file listed in the Starter's kit.json - and move a project to the new version. Use whenever project work needs something in those libraries or kit files, or a project must take a newer kit.
---

# Change the kit

The kit is made in four places, always in this order. A project never holds its own copy: the boundary tests
(`test/unit/power-kit-boundary.test.ts`, `flowkit-boundary.test.ts`) fail on a copy in `src/` or `flows/`, a patched
`node_modules` or `.venv`, or a workspace/path source.

| What | Repository (local folder) | Released as |
| --- | --- | --- |
| `@core`, `@ui`, `@schema-dsl` | TC-Program-Integration/power-kit (`../power-kit`) | npm `@tc-program-integration/power-kit` |
| `flowkit` | TC-Program-Integration/power-flowkit (`../power-flowkit`) | PyPI `power-flowkit` |
| tools, configs, tests in `kit.json` | TC-Program-Integration/Power-Platform-Starter | Starter tag `v<x.y.z>` |
| a project | its own repository | takes the above with `pnpm kit:update` |

## 1. Change the package (if the library changes)

1. In the package repo: branch, change, add tests, then `pnpm check` (power-kit) or `uv run pytest` plus the lint
   commands in its README (power-flowkit). Add a `CHANGELOG.md` entry under `## [Unreleased]`.
2. Both package repos are **public**: nothing environment-specific (no org URLs, ids, names). Commits use your GitHub
   no-reply address: `git config user.email <id>+<user>@users.noreply.github.com` in that repo.
3. Pull request, CI green (Node 22/24/26 for power-kit), merge.
4. Release:
   - power-kit: `pnpm version patch|minor`, then `git push --follow-tags`. The Publish workflow publishes to npm with
     trusted publishing; npm shows the version after about 2 minutes. Rename `[Unreleased]` to the version.
   - power-flowkit: `uv version --bump patch|minor`, commit, `git tag -a v<version> -m <version>` (annotated, or
     `--follow-tags` skips it), `git push --follow-tags`.
   - Check: `npm view @tc-program-integration/power-kit version`, or
     `(irm https://pypi.org/pypi/power-flowkit/json).info.version` in PowerShell.

## 2. The Starter

1. Raise `"@tc-program-integration/power-kit": "^x.y.z"` in `package.json` and/or `power-flowkit==x.y.z` in
   `pyproject.toml`; `pnpm install`, `uv sync`.
2. A new or changed UI component gets a panel in `src/features/quick-task/page/showcase/` and a test in
   `test/unit/quick-task-showcase.test.tsx`, and its row in the docs repo's `tools/libraries/power-kit/` pages (and
   `internal/guide/8-reference/web-resources/core-and-ui-components.md` for a new component).
   Labels in a showcase panel must not repeat the page's own button names (Save, Cancel): page tests find buttons
   by name and fail on two.
3. A kit file change (anything in `kit.json`) is made here, never in a project. A new tool or script used by the kit
   is added to `kit.json`.
4. `pnpm check`, pull request, merge, then release: `pnpm version patch|minor` runs `release:upgrade-check` (it builds
   a project from the previous tag, upgrades it to the working tree and runs its checks), then
   `git push --follow-tags`. If the upgrade check fails, the failure is real for every project: fix it, do not skip it.

## 3. A project

1. `pnpm kit:update` (from the Starter next to it; it also moves power-kit to the Starter's version), then
   `pnpm install` and `uv sync`.
2. `pnpm kit:status` lists files that differ from the Starter. Differences are listed on purpose in the project's
   `kit.json` `exclude`.
3. Run the project's checks, commit "Kit x.y.z", pull request.
4. A fix found in a project's kit file goes back with `pnpm kit:push --pr` (a pull request on the Starter), never by
   editing the project's copy alone.

## In scripts

`pnpm install` without a terminal needs `CI=true` (PowerShell: `$env:CI='true'`) and `--no-frozen-lockfile` when the
lockfile must change; otherwise it stops with ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY.

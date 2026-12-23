---
name: kit-troubleshooting
description: Known failures of the kit's tools on Windows and in CI (pnpm, git hooks, vitest, pac, XrmToolBox CLI, GitHub Actions) and their fixes. Use when a command, hook, install or test fails in a way that does not come from the change being made, before trying workarounds.
---

# Kit troubleshooting

Check this list before inventing a workaround. If a fix here is wrong or a new failure is found, update this file.

## Installs and scripts

| Symptom | Cause and fix |
| --- | --- |
| `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY` | pnpm without a terminal: set `CI=true` (`$env:CI='true'`), add `--no-frozen-lockfile` if the lockfile must change |
| `pnpm --version` throws a SyntaxError, hooks crash with "Invalid or unexpected token" | Corepack's cached pnpm is corrupt: rename `%LOCALAPPDATA%\node\corepack\v1\pnpm\<version>`; Corepack downloads it again |
| `spawnSync git ENOENT` from a tool | git is not on PATH in that shell (for example a broken scoop shim): fix PATH or `scoop reset git` |
| A PowerShell argument like `--only a,b` arrives split | PowerShell splits on commas: quote it, `--only "a,b"` |

## Tests and checks

| Symptom | Cause and fix |
| --- | --- |
| `pnpm check` dies with exit code 3221225477 | Node crashed under load (web and flow checks run in parallel). Run `pnpm check:web` and `pnpm check:flows` separately |
| `EBUSY: resource busy or locked` in a temp folder (`first-feature`, `kit-pyproject` tests) | Windows (antivirus or indexer) holds a file the test rewrites. Re-run that test file alone; it is not a failure of the change |
| `commands.test.ts` fails locally only | It compares `commands.md` in `../docs` with `package.json`; a stale local docs clone or a personal CLAUDE.md mentioning commands confuses it. `git pull` in `../docs` |
| Page tests: "Found multiple elements with the role button and name ..." | Two buttons share a name (often a showcase panel copying Save or Cancel). Rename one |
| Tests pass alone but fail in the full run with dates | The vitest config sets `TZ=America/Toronto`; a test that builds dates without it drifts |

## Git and GitHub

| Symptom | Cause and fix |
| --- | --- |
| The pre-push hook runs every check and crashes | Push with `git push --no-verify` and rely on CI; the commit hook (lint-staged) still runs |
| All CI jobs fail in 5 to 10 seconds with no step run | Look at the run: "recent account payments have failed or your spending limit needs to be increased" is the org's Actions billing, not the change. Ask the org owner; merging meanwhile needs the local checks and an admin merge |
| Stacked pull requests: merging the parent with `--delete-branch` closed the child | Merge without `--delete-branch`, `gh pr edit <child> --base main`, then delete the merged branch |
| From a git worktree, kit tests changed the main clone (`core.bare = true`) | Hooks export `GIT_DIR`; `test/setup.ts` strips `GIT_*`. If it happens: `git config core.bare false` and `git read-tree HEAD` in the main clone |

## Dataverse tools

| Symptom | Cause and fix |
| --- | --- |
| `pac ... --xml` throws XmlException | Use `--xmlFile <path>` |
| `pac data import/export` does not exist | Only the Windows (.NET Framework) pac has it, the one installed by the Power Platform VS Code extension |
| pac or XrmToolBox CLI sign-in fails with AADSTS70043 / AADSTS50076 | Conditional access expired the token: `pac auth create` again (untick "sign in as current user" in CMT so OAuth prompts) |
| XrmToolBox CLI exits 130 | `--yes` was put after `--`: global options go before `run` |
| A web resource change does not show in the app | The app iframe caches the versioned script: hard reload (Ctrl+F5); for a button icon, publish the button's table (see the project's deploy skill) |
| Power Automate `empty()` fails on a number or choice | Use `equals(x, null)` or `empty(string(coalesce(x, '')))` |

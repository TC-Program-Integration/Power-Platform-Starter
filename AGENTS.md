# Rules for AI agents (Power-Platform-Starter)

This file is read by Codex (`AGENTS.md`) and by Claude Code (through `CLAUDE.md`). It is the one place for the rules;
do not add a second copy. Personal preferences go in `AGENTS.override.md` or `CLAUDE.local.md` (both git-ignored).

## What this repository is

The template every Program Integration Power Platform project starts from: React web resources (`src/features/`),
Python flows built into Power Automate JSON with flowkit (`flows/`), the Dataverse schema as code (`schema/`), and the
tools that build, check and deploy them (`tools/`). The files listed in `kit.json` are the shared kit: projects take
them with `pnpm kit:update`. The libraries are packages, made in their own public repositories: the npm package
`@tc-program-integration/power-kit` (`@core`, `@ui`, `@schema-dsl`; `../power-kit`) and the PyPI package
`power-flowkit` (`import flowkit`; `../power-flowkit`).

## Read before working

- The guide (docs repo, `../docs/src/content/docs/internal/guide/`,
  https://tc-program-integration.github.io/docs/internal/guide/):
  the rules are `8-reference/project/conventions.md`, the design `1-learn/02-how-the-project-works.md`, the React side
  `1-learn/03-react-in-web-resources.md`, the commands `8-reference/project/commands.md`.
- The skills in `.agents/skills/` (below): open the one that matches the task before starting it.

## Commands

| Task | Command |
| --- | --- |
| One test file while working | `pnpm vitest run <test file>` |
| One flow folder's tests | `uv run python -m unittest discover -s flows/lib/<flow>/tests -t flows -p "test_*.py"` |
| Format, lint, types (web) | `pnpm format:check`, `pnpm lint`, `pnpm type-check` |
| Every check before a pull request | `pnpm check`, plus `pnpm test:e2e` when a page changed |
| Build | `node tools/build.mjs` (web resources), `uv run python flows/build-all.py` (flows) |
| New feature | `pnpm new:feature` (template: `tools/templates/feature`) |
| Read Dataverse | `pnpm dv:q` (FetchXML through pac, read-only) |
| Deploy to dev | `pnpm deploy:dev` (see the project's deploy skill, if it has one) |

## Rules

- Every function, class, method, interface and type in `src/` has a doc comment; every module, class, function and
  method in `flows/` has a docstring. Never silence a rule with a comment; use `unknown` and narrowing, never `any`.
- React: function components and hooks only; markup in JSX, styles in `.css` files (no `style={}`, no HTML strings);
  non-drawing code (core, logic, load, formState) stays free of React.
- No code, test, tool or flow file is longer than 175 lines (a test enforces it; Markdown is not counted).
- No emojis anywhere (UI, labels, code). Use Fluent icons or clean accessible SVGs.
- User-facing text is in English and French.
- Python is managed with uv (`pyproject.toml`, `uv.lock`); there is no requirements.txt.
- Kit libraries change only in their package repository, then a release, then the Starter, then the projects
  (skill `kit-change`). Never a copy in `src/` or `flows/`, a patch of `node_modules` or `.venv`, or a path source.
- In the Starter, `src/features/quick-task` showcases every UI kit component: a new or changed component gets a
  showcase panel and a test in the same change.
- A change to a command, setting or behaviour updates its docs page in the same piece of work (skill `docs-change`).
  The docs repo is public: no environment addresses, ids, people's names, emails or keys.
- Dataverse is read through pac. Writes go only through the project's deploy tools, to dev, unless the project's
  rules say otherwise. Production is never changed by an agent.
- Commit messages and pull requests carry no AI attribution lines.

## How a change goes in

1. Branch from `main`; make the change with its tests; run the targeted tests while working.
2. For a visible change, show it (local preview `pnpm dev`, or a deploy to dev) before polishing.
3. Run the checks, push, open a pull request, watch CI (`gh pr checks <n> --watch`), merge when green.
4. Release the Starter with `pnpm version patch|minor` (it runs the upgrade check), then `git push --follow-tags`.

## Skills

| Skill | Use it when |
| --- | --- |
| `kit-change` | a change touches power-kit, power-flowkit or a kit file (`kit.json`), or a project needs a newer kit |
| `docs-change` | a command, setting, page or flow changed, or a docs page must be written |
| `kit-troubleshooting` | a command, hook, test or install fails in a way that is not the change's fault |

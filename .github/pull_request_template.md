## What changes

Before:

After:

## How it was checked

- [ ] `pnpm check` passes locally (format, lint, types, tests with coverage, flow checks, docs build)
- [ ] `pnpm test:e2e` passes if a page changed
- [ ] A flow change was reviewed in `flows/out/<key>/flow.json` and tried in dev before test
- [ ] In a project: no change to the power-kit (`@core`, `@ui`, `@schema-dsl`) or to flowkit. It is made in the [power-kit](https://github.com/TC-Program-Integration/power-kit) or [power-flowkit](https://github.com/TC-Program-Integration/power-flowkit) repository, published, then taken with `pnpm kit:update` ([change the power-kit](https://tc-program-integration.github.io/docs/guide/7-maintain/change-the-power-kit/))
- [ ] In the starter: a new power-kit version used here has a showcase panel (for a component) and a row in the reference

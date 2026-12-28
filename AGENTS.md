# dms-database

`@antelopejs/dms-database`, the database console of the AntelopeJS DMS: a backend module with its Vue frontend.

## Layout

- `src`: the backend module. `src/pages` declares the pages as DMS blocks; `src/routes` serves the module's API.
- `frontend-vue`: the Vue layer, registered through `dms.frontend.ts` under the `DmsDatabase` prefix. ESLint and Prettier own it, not oxlint and oxfmt. `app/build` is private to the layer and imported by path. `build/backend-boundary.ts` is a Vite plugin, registered by `dms.frontend.build.ts` and by the vitest config, that fails a build, the dev server or a test when the frontend resolves a module under the backend `src`.
- `playground`: a project with a `demo` and a `shop` schema. It has its own lockfile and is not a workspace package.
- `skills` ships in the package, declared under `antelopeJs.skills`. `docs` is not packed; it is the source of the module's pages on the documentation site.

`frontend-vue` is a pnpm workspace package with its own lockfile (`shared-workspace-lockfile=false`), so one root install covers both.

## Versioning

- `@antelopejs/dms-frontend` is capped below the next minor (`<0.16.0`), in `package.json`, `frontend-vue/package.json` (`engines`), `playground/package.json` and the README requirements list (`renderer 0.15`). Move the four together.
- The release commit writes `CHANGELOG.md`. Upgrade notes for that version follow in a separate `docs(changelog)` pull request, under `### Upgrade notes`.

## Tests

The harness (`src/test/harness.ts`) boots a real DMS against an in-memory MongoDB. Set `DMS_SOURCE=/absolute/path/to/dms` to test against a local DMS runtime. `antelope-lock/` holds the lockfile of each module the harness installs, so a cached and a fresh install get the same dependencies; commit what `pnpm test` records there.

`pnpm run checks` does not run the Vue tests (`pnpm test:layer`), the generated-app build (`pnpm test:frontend`) or the playground build; CI runs them in their own jobs. The playground is linted and type-checked, against the root install; build it with `pnpm --dir playground install --ignore-workspace --frozen-lockfile && pnpm --dir playground build`.

`e2e/` is the Playwright suite of the module's feature journeys, one spec per feature, run on the `e2e/playground` project with one worker, two in CI; each worker starts its own MongoDB, backend and dashboard on free ports. After `pnpm e2e:build`, `pnpm e2e:run specs/<feature>.spec.ts` runs one feature without a rebuild.

<!-- antelopejs-guardrails:start -->
<!-- Managed by @antelopejs/tooling-configs. `antelopejs-sync` rewrites everything between these markers; write repository-specific guidance outside them. -->

## Guardrails

CI runs `pnpm run checks` in full on every pull request and reports what failed. The commit hook formats and lints the staged files. Locally, check only what you touched, one test file and not the suite, as the [`verify-changes`](.agents/skills/verify-changes/SKILL.md) skill says.

### Comments

Say it in code: a constraint in a type, a lint rule or a test, a public item's contract in TSDoc. Other comments are lint directives naming their rules, `@ts-expect-error <reason>`, `SAFETY: <reason>` above a type assertion, and license or tool directives. A reason states what the code does now.

### Tests

Each test names the wrong implementation it fails on, or is deleted. Drive behaviour through the public interface. An invariant over many files is a lint rule.

### Review

No tool checks these:

- A type guard checks the nested elements and values it claims.
- A no-upward import rule rejects same-tier peers; probe it with an import.
- A finding only an evasion or a patched internal can trigger goes under Attention and never blocks.

### Suppressions

`guardrails.suppressions.json` caps lint directives, `@ts-expect-error`, `SAFETY:` comments and rules a lint config turns off. Over a cap, fix the code or remove another suppression of that kind; only the operator raises a number. After removing suppressions, run `pnpm run suppressions:update` and commit the file.

### Budgets

`guardrails.budgets.json` holds performance budgets, every number a ceiling the tests read. Bring a measurement back under its budget; a pull request that raises one fails `checks` unless a commit message or the pull request body has a `Budget-Raise: <reason>` line.

<!-- antelopejs-guardrails:end -->

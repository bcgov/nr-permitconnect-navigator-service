# AGENTS.md

Rules for AI coding agents that the code and tooling don't show. Follow the patterns in the existing code for
everything else.

## Standards

Read these before working in their area:

- [app/src/db/README.md](app/src/db/README.md): database migrations, Prisma sync and code enums.
- [frontend/tests/TESTING-STANDARDS.md](frontend/tests/TESTING-STANDARDS.md): frontend tests.

## Commands

- `app/` and `frontend/` are separate npm packages, each with its own `node_modules` and lockfile. Run their scripts
  from inside them. The root package only installs the git hooks: on a fresh clone, run `npm i` there too.
- While iterating, run one test file with `npx vitest run <path>`. `npm run test` typechecks, lints and runs the whole
  suite with coverage, so save it for before a commit.
- After editing frontend specs, run `npm run format:tests` in `frontend/`. Lint doesn't check the blank lines it fixes.
- `npm run dev` (both packages), `npm run start` and `npm run test:watch` (`app/`), and `npm run debug`,
  `npm run preview` and `npm run test:dev` (`frontend/`) never exit. Don't run them in the foreground and wait.

## Gotchas

- The Prisma client in `app/src/db/generated/` is git-ignored and is not built on install. After `npm i`, or after
  pulling a change to `schema.prisma`, run `npm run prisma:generate` in `app/`, or typecheck and tests fail. It needs
  `DATABASE_URL` set, but never connects, so any placeholder URL works. Unit tests mock Prisma and need no database.
- `app/src/db/prisma/schema.prisma` is pulled from the database. Never edit it by hand: change the database with a Knex
  migration and `npm run prisma:migrate`, which applies it and re-pulls the schema. That needs a running Postgres, with
  `DATABASE_URL` in `app/.env` and `server.db.*` in `app/config` pointing at the same database. Never run
  `prisma migrate` or `prisma db push`.
- Never edit a migration once it is merged. Deployed databases record migrations by name, so add a new one instead.
- `frontend/src/types/api/generated.ts` is committed and generated from the backend routes. After changing a route,
  its Zod schemas or an `operationId`, run `npm run docs:types` in `app/` and commit the result. Code-table enums in
  both packages come from `npm run prisma:enums`, which needs the database. Never edit either by hand.
- Add dependencies at exact versions with `npm i -E`; plain `npm i` saves a `^` range.

## Don't change unless asked

- Version numbers in `package.json`, `charts/pcns/Chart.yaml`, the chart README and `SECURITY.md`.
  `npm run release -- <x.y.z>` sets them.
- Dependency versions. Renovate upgrades them weekly. Keep `iframe-resizer` on 4.x: v5+ is GPL-3.0.
- `charts/`, `infra/`, `.github/workflows/`, `.github/environments/`, `.github/CODEOWNERS` and `COMPLIANCE.yaml`.
- Tracked files in `app/config/`: never put secrets in them. Local values go in the git-ignored `app/.env` and
  `app/config/local*.json`.

## Commits

- Before every commit, run `npm run test` in both `app/` and `frontend/`, even if the change touches only one of
  them. Commit only if both pass; a lint or typecheck failure counts as a failure. Otherwise report the failure.
- Write the commit body as prose that says what changed and why. Mark a breaking change with `!` after the type or
  scope (`refactor!:`) and a `BREAKING CHANGE:` footer that says what callers must change.

## Pull requests

- Give a title in Conventional Commits style, e.g. `feat(frontend): link the header title back to home`.
- Read [.github/pull_request_template.md](.github/pull_request_template.md) each time, since it may change, and fill
  in every section:
  - Replace the `<!-- guidance -->` comments with real content.
  - Under "Types of changes", uncomment only the types that apply.
  - In the Checklist, tick only the boxes that are true. Tick "unit tests pass" only after both suites have passed.

## Jira tickets

Follow [.github/ticket-template.md](.github/ticket-template.md).

## Code

- Comments explain why, not what.
- Doc comments are TSDoc. Write `@param name - description` with the dash, even where older code omits it.
- Check mocked calls with both `toHaveBeenCalledTimes(n)` and `toHaveBeenCalledWith(...)`, even where existing tests
  check only one.

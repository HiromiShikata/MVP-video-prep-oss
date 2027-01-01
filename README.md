# StyleCut

StyleCut is the planned name of a web app for cutting clips from source videos. This repository holds the Worker API, its domain logic, the React screens, and the deployment configuration for clip candidates, clip checks, subtitles, exports, source media, style guides, tenants, users, roles, and invitations.

## Status

This repository holds:

- the Worker entry and its API routes, including clip routes and the retention use case that deletes expired source media;
- the domain logic for clips, processing states, CSV export, and the shared CSV escape;
- the React entry with the shared theme, the app shell, and one screen module per feature, each with Storybook stories for its components;
- the dashboard, which shows an empty state when no item needs action;
- the CI workflow and the import-direction check;
- the `production` environment in `wrangler.toml`, which declares its bindings. Merging a change here does not deploy it.

The retention use case is controlled by the `RETENTION_DELETION_ENABLED` variable. It is `"false"` both at the top level and in the `production` environment of `wrangler.toml`, so the retention use case deletes no media until that variable is changed.

## Stack

- TypeScript, Hono on Cloudflare Workers, Cloudflare D1, R2, and Workers AI (bindings declared in `wrangler.toml`)
- React, Vite, Tailwind CSS, lucide icons, Noto Sans JP
- Vitest for unit tests, Playwright for end-to-end tests, Storybook for components
- pnpm, Biome for lint and format

## Setup

Requires Node.js 22 or later and pnpm 10.

```sh
pnpm install
```

`pnpm install` also points git at `.githooks`, whose pre-push hook runs lint, typecheck, and the tests related to the push in both the `unit` and `workers-runtime` projects (see "Test groups" under Commands).

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm lint` | Biome check for `src`, `web`, `scripts`, and `e2e` |
| `pnpm typecheck` | TypeScript check for the Worker side and the web side |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm check:boundaries` | Import-direction check (see below) |
| `pnpm build` | Build the web app into `dist/web` |
| `pnpm build-storybook` | Build the Storybook into `storybook-static` |
| `pnpm storybook` | Run Storybook on port 6006 |
| `pnpm test:e2e` | Playwright end-to-end tests against the built web app |

### Test groups

`vitest.workspace.ts` defines two groups. The `workers-runtime` group lists the test files that start a Workers runtime (Miniflare or the wrangler platform proxy, which runs workerd). The `unit` group holds every other test file. Together they are every test file.

The pre-push hook runs lint and typecheck, then the tests related to the pushed commits: the `unit` group, and the `workers-runtime` files one at a time (`--no-file-parallelism`). `pnpm test` runs both groups in full. The CI `unit-test` check runs the tests related to the pull request in both groups. A new test file that starts a runtime should be added to the `workers-runtime` list.

### First SuperAdmin in the local D1

Apply the migrations to the local D1 database, then create the first SuperAdmin. The three values come from environment variables only, and the password is hashed before it reaches the database. Nothing is written to a file that is committed.

```sh
pnpm exec wrangler d1 migrations apply DB --local
STYLECUT_SUPER_ADMIN_EMAIL=admin@example.com \
STYLECUT_SUPER_ADMIN_NAME="Local Admin" \
STYLECUT_SUPER_ADMIN_PASSWORD="<a password of at least 8 characters>" \
pnpm tsx scripts/createFirstSuperAdmin.ts
```

Without an argument the script writes to the local database. To write to the published database, pass `--remote` explicitly; the password is read from `STYLECUT_SUPER_ADMIN_PASSWORD` and is never printed:

```sh
STYLECUT_SUPER_ADMIN_EMAIL=admin@example.com \
STYLECUT_SUPER_ADMIN_NAME="Admin" \
STYLECUT_SUPER_ADMIN_PASSWORD="<a password of at least 8 characters>" \
pnpm tsx scripts/createFirstSuperAdmin.ts --remote
```

The script refuses to run a second time for the same email, because the user row is unique.

### Deploy

Deploy the production environment with:

```sh
pnpm exec wrangler deploy --env production
```

`[env.production.vars]` sets `RETENTION_DELETION_ENABLED` to `"false"`, so the daily run deletes nothing for retention. The daily run still marks stalled processing as failed. The top-level Worker (`wrangler deploy` without `--env`) also keeps the value `"false"`.

#### Enabling retention deletion

Change it only after the owner has approved automatic deletion. In a pull request that cites the approval, set `RETENTION_DELETION_ENABLED = "true"` under `[env.production.vars]` in `wrangler.toml`, merge it, then deploy with the command above. Do not set it under the top-level `[vars]`.

#### What the first run deletes

The daily run at 00:00 UTC, for each source media whose retention period has passed:

- deletes its video, transcripts, clip candidates and subtitles from R2 and D1;
- deletes every export that holds one of its candidates: the export history entry and its file in R2. An export that combines the subtitles of several media is deleted as a whole, including the parts taken from media that have not expired.

Source media within its retention period, and its candidates and subtitles, are kept. Exports are made again from those candidates.

## Where code lives

Dependencies point inward: `domain` imports nothing outside itself, and the other layers import inward.

| Path | Holds |
| --- | --- |
| `src/domain` | Domain types and rules. Imports nothing outside `src/domain` and no packages |
| `src/usecase` | Use cases that combine domain types with the ports they need |
| `src/adapter` | Implementations of the ports (D1, R2, AI, HTTP endpoints) |
| `src/worker` | The Cloudflare Worker entry, Hono app, and bindings type |
| `web/src` | The React app. Each screen is `web/src/screens/{screen}/` with `index.tsx` (container), `domain/`, and `adapter/presentation` and `adapter/repository` |
| `web/src/components/ui` | Shared UI parts (shadcn/ui style). Presentational, no hooks |
| `migrations` | D1 SQL migrations applied in order |
| `e2e` | Playwright end-to-end tests |
| `scripts` | Repository tooling, including the import-direction check |

Rules enforced by `pnpm check:boundaries` and CI:

- A file under `src/domain` may import only files under `src/domain`, and no packages.
- A presentational file (`adapter/presentation/**` or `web/src/components/**`) may not import a hook (a module named `use*`) or anything under a `repository` directory.
- Container files (`web/src/screens/{screen}/index.tsx`) combine presentational components with hooks.

## Product name

The product name is defined once in `src/domain/product.ts` and imported from there.

## License

MIT. See [LICENSE](LICENSE).

## Review evidence

Storybook is built in CI (`pnpm build-storybook`), and it has no hosted URL yet, so pull requests do not list story URLs. A pull request that changes what a user sees attaches before and after screenshots of the running app at 1280px and 390px width, and a design reference for each screen. The design reference is the latest approved image of the screen; any private text in it is painted out before it is attached to a public repository.

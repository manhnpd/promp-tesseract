# Persistence Tooling Modernization — Design Spec

- **Date:** 2026-07-16
- **Status:** Draft — pending user review
- **Owner:** manhnpd + Claude Code
- **Scope:** `src/lib/db/`, `src/lib/repos/`, `src/lib/data.ts`, `supabase/schema.sql`, drizzle migrations, observability, testing

## 1. Background

PrompTesseract's persistence layer currently runs on two backends in parallel:

- **libSQL / Turso** for local dev + production fallback (`src/lib/db.ts`).
- **Supabase Postgres** for hosted production (`supabase/schema.sql`).

These are connected through `src/lib/data.ts` as a swappable abstraction. The current setup has known limitations:

- `queryOne / queryAll / queryRun` return `any` — no end-to-end type safety.
- Schema is split between hand-written `ensureSchema()` (sqlite) and a single `supabase/schema.sql` file (Postgres) — drift risk.
- Migrations are not versioned: schema changes are applied on boot with no rollback story.
- No query observability; no slow-query detection; no connection metrics.
- No structured seed/snapshot tooling.

## 2. Goals

1. **Type-safe queries end-to-end** — no `any` returns from DB layer.
2. **Zero-downtime migrations** — schema changes ship without service interruption.
3. **Run locally + in CI without hosted services** — devs and CI can use sqlite + docker postgres.
4. **Keep both backends** — do not force a single-backend decision in this spec.
5. **Modernize tooling** — versioned migrations, observability, seed/snapshot.

## 3. Non-Goals

- Switching to a single backend (deferred to a future spec).
- Replacing `iron-session` auth (untouched in this spec).
- Building a custom backup pipeline (we use Supabase PITR + Turso backups).
- ORM conveniences like eager-loading relations across many joins (only basic relations are in scope).

## 4. Architecture

### 4.1 Layers (top → bottom)

```
┌──────────────────────────────────────────────────────┐
│  Application code (API routes, server components)    │
│  - src/app/api/**, src/lib/queries.ts, server actns  │
└────────────────┬─────────────────────────────────────┘
                 │ imports typed repositories
┌────────────────▼─────────────────────────────────────┐
│  Repository layer  (replaces data.ts + admin-q.ts)   │
│  - src/lib/repos/*.ts                                │
│  - One fn per use case: getUserById, listPrompts...  │
│  - Returns typed models (InferSelectModel)           │
└────────────────┬─────────────────────────────────────┘
                 │ uses Drizzle client
┌────────────────▼─────────────────────────────────────┐
│  Drizzle ORM client  (one per backend)               │
│  - src/lib/db/client.sqlite.ts  (libSQL / Turso)     │
│  - src/lib/db/client.pg.ts      (Postgres / Supabase)│
│  - Selected by env at boot                          │
└────────────────┬─────────────────────────────────────┘
                 │
┌────────────────▼─────────────────────────────────────┐
│  Database (libSQL file | Turso | Supabase Postgres)  │
└──────────────────────────────────────────────────────┘
```

### 4.2 Directory layout

```
src/lib/
├── db/
│   ├── schema.sqlite.ts       # Drizzle schema for libSQL
│   ├── schema.pg.ts           # Drizzle schema for Postgres
│   ├── schema.types.ts        # shared TS types (InferSelectModel etc.)
│   ├── client.sqlite.ts       # libSQL client factory
│   ├── client.pg.ts           # Postgres client factory
│   ├── observability.ts       # query logger wrapper
│   ├── errors.ts              # RepoError class + codes
│   └── index.ts               # exports the active client based on env
├── repos/
│   ├── user.ts                # getUserById, updateProfile, ...
│   ├── auth.ts                # session lookup
│   ├── subscription.ts        # getPlan, tryConsumeTokens
│   ├── prompt.ts              # public gallery, private prompts
│   ├── template.ts            # template metadata
│   ├── payment.ts             # VN gateway records
│   ├── team.ts                # members, ACL
│   ├── audit.ts               # event log
│   ├── like.ts                # likes
│   ├── email.ts               # email subscriptions
│   └── _errors.ts             # re-export from db/errors.ts
├── data.ts                    # deprecated shim → re-exports from repos/*
└── ...

drizzle/
├── migrations.sqlite/         # drizzle-kit generated for sqlite
├── migrations.pg/             # drizzle-kit generated for postgres
└── schema-consistency.test.ts
scripts/
├── migrate.ts                 # apply pending migrations
├── seed.ts                    # idempotent dev fixtures
├── snapshot.ts                # export data (anonymized)
└── restore.ts                 # import data
```

### 4.3 What gets removed

- `src/lib/db.ts` → replaced by `src/lib/db/*`.
- `supabase/schema.sql` → replaced by `drizzle/migrations.pg/0000_init.sql`.
- Direct `@/lib/db` imports scattered across codebase → consolidated into repos.

### 4.4 What stays

- `iron-session` auth flow (above repo layer).
- All API route shapes (consumers do not change; only their internals).
- `src/lib/types.ts` UI-only enums (Drizzle enums + a few UI enums remain).

## 5. Schema definition

### 5.1 Two-file strategy

Drizzle's API differs significantly between `sqlite-core` and `pg-core` (e.g. `text()` vs `varchar()`, `integer({ mode: 'timestamp' })` vs `timestamp()`). Forcing a single shared file would push the code into escape hatches. Therefore:

- `src/lib/db/schema.sqlite.ts` — Drizzle sqlite-core tables.
- `src/lib/db/schema.pg.ts` — Drizzle pg-core tables.
- `src/lib/db/schema.types.ts` — exported TS types via `InferSelectModel<typeof sqliteTable>` and `InferInsertModel<...>`. Both files must export type-identical names.

### 5.2 Type mappings

| Concept | sqlite-core | pg-core | Notes |
|---|---|---|---|
| ID | `text('id')` (cuid) | `uuid('id').defaultRandom()` | **Use uuid on both** for parity with current Supabase |
| Timestamps | `integer('created_at', { mode: 'timestamp' })` | `timestamp('created_at').defaultNow()` | Drizzle converts |
| JSON | `text('meta', { mode: 'json' }).$type<T>()` | `jsonb('meta').$type<T>()` | |
| Enum | `text('status', { enum: [...] })` | `pgEnum('status', [...])` | PG has native, sqlite uses check constraint |
| Booleans | `integer({ mode: 'boolean' })` | `boolean()` | |

### 5.3 RLS strategy

Keep **defense in depth**: RLS policies in Postgres stay; application-layer checks in repos also enforce the same rules. After stabilization, the option to drop RLS in favor of app-only is open (future spec).

### 5.4 Supabase triggers

`on_auth_user_created` trigger is replaced by an application-layer handler: on successful signup, repo creates a `profiles` row in the same transaction. The Postgres trigger remains as a backup, generated as a custom Drizzle migration.

### 5.5 Naming convention

- Column names: `snake_case` (SQL standard).
- TS identifiers: `camelCase`.
- Example:
  ```ts
  import { sqliteTable } from 'drizzle-orm/sqlite-core';
  export const users = sqliteTable('users', {
    id: text('id').primaryKey(),
    email: text('email').notNull().unique(),
    createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  });
  ```

## 6. Migration strategy

### 6.1 Workflow

```
dev changes schema.sqlite.ts + schema.pg.ts
         │
         ▼
$ pnpm db:gen
   → drizzle-kit generate --config drizzle.config.sqlite.ts
   → drizzle-kit generate --config drizzle.config.pg.ts
         │
         ▼
diff review: drizzle/migrations.sqlite/0001_foo.sql
            drizzle/migrations.pg/0001_foo.sql
         │
         ▼
$ pnpm db:migrate:dev
   → applies locally
   → tests run
         │
         ▼
PR — CI checks:
  - migration apply on fresh sqlite
  - migration apply on fresh postgres (docker in CI)
  - schema consistency test
         │
         ▼
merge → deploy
   → production: pending migrations apply on boot, behind advisory lock
```

### 6.2 File layout

```
drizzle/
├── migrations.sqlite/
│   ├── 0000_init.sql
│   ├── 0001_add_profiles_bio.sql
│   └── meta/_journal.json
├── migrations.pg/
│   ├── 0000_init.sql
│   ├── 0001_add_profiles_bio.sql
│   └── meta/_journal.json
└── schema-consistency.test.ts
```

### 6.3 Initial migration

`0000_init.sql` reproduces the entire current schema. Generated using `drizzle-kit pull` (introspect from DB) rather than hand-written to avoid drift. One-time effort.

### 6.4 Zero-downtime pattern

For every breaking migration (column drop, type change, NOT NULL add):

1. **Expand** (migration 1) — add new column nullable, new table, or dual-write trigger.
2. **Migrate code** (deploy) — code reads from new structure, dual-writes to old.
3. **Contract** (migration 2, deploy later) — drop old column, stop dual-write.

A `-- @expand-only` marker in the migration filename flags migrations that need a follow-up contract; CI fails the build if a follow-up is not present.

### 6.5 Rollback

Drizzle migrations are **forward-only by default**. Rollback via:

- A new migration reversing the change (manual `down` SQL in the file header).
- Or restoring from snapshot (Section 9).

No automatic rollback in production. Every breaking migration must have `up` and `down` SQL in a comment header for review.

### 6.6 Advisory lock

- Postgres: `pg_advisory_xact_lock(hashtext('promp_tesseract_migrations')::bigint)`.
- libSQL: `BEGIN IMMEDIATE`.

Only one instance applies migrations per deploy; others wait. The lock is released automatically at the end of the migration transaction.

### 6.7 Scripts (package.json)

```json
{
  "db:gen":         "drizzle-kit generate --config drizzle.config.sqlite.ts && drizzle-kit generate --config drizzle.config.pg.ts",
  "db:migrate:dev": "tsx scripts/migrate.ts --env=development",
  "db:migrate:prod":"tsx scripts/migrate.ts --env=production",
  "db:studio":      "drizzle-kit studio",
  "db:diff":        "drizzle-kit pull --print"
}
```

## 7. Repository layer

### 7.1 Pattern

```ts
// src/lib/repos/user.ts
import { eq } from 'drizzle-orm';
import { users, type User } from '@/lib/db/schema.types';
import { getDb } from '@/lib/db';
import { RepoError } from '@/lib/db/errors';

export async function getUserById(id: string): Promise<User | null> {
  const db = getDb();
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function updateProfile(
  id: string,
  patch: Partial<Pick<User, 'displayName' | 'avatarUrl'>>,
): Promise<User> {
  const db = getDb();
  const [updated] = await db
    .update(users)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(users.id, id))
    .returning();
  if (!updated) throw new RepoError('user_not_found');
  return updated;
}
```

### 7.2 Hard rules

1. **Each repo function returns `Promise<T>`** where `T` is `InferSelectModel` or an explicit union. No `any`, no `unknown` without cast.
2. **Input validation at the edge (Zod)**, not in the repo. Repo trusts its input.
3. **Never throw raw DB errors.** Map to `RepoError` with semantic codes (`'user_not_found'`, `'quota_exceeded'`, ...). API route handles the code.
4. **Transactions for multi-step writes** via `db.transaction(async (tx) => { ... })`.
5. **Permission checks live in the repo**, not the route, except where HTTP context is required (rate limit, IP).

### 7.3 Backward-compat shim

`src/lib/data.ts` is not deleted immediately. It becomes a re-export shim:

```ts
// src/lib/data.ts (deprecated, kept for migration)
export { getUserById as dataGetUser } from './repos/user';
// ...
```

Consumers migrate file by file. Track progress via `grep -r "from '@/lib/data'" src/` until zero. Then delete the shim.

### 7.4 File grouping

```
src/lib/repos/
├── user.ts
├── auth.ts
├── subscription.ts
├── prompt.ts
├── template.ts
├── payment.ts
├── team.ts
├── audit.ts
├── like.ts
├── email.ts
└── _errors.ts
```

## 8. Observability

### 8.1 Wrapper

`getDb()` returns a Drizzle client wrapped with query logging:

```ts
// src/lib/db/index.ts
import { drizzle as drizzleSqlite } from 'drizzle-orm/libsql';
import { drizzle as drizzlePg } from 'drizzle-orm/postgres-js';
import * as sqliteSchema from './schema.sqlite';
import * as pgSchema from './schema.pg';
import { withQueryLogging } from './observability';

function build() {
  if (process.env.DATABASE_DIALECT === 'pg') {
    return withQueryLogging(drizzlePg(client, { schema: pgSchema }), 'pg');
  }
  return withQueryLogging(drizzleSqlite(client, { schema: sqliteSchema }), 'sqlite');
}
```

### 8.2 Query logging

Each query logs: timestamp, duration (ms), statement, parameter hash (raw values are not logged), caller (file:line via `Error().stack` in dev), result row count.

- **Dev:** pretty pino-style log to stdout.
- **Production:** Vercel logs + optional Sentry (already configured elsewhere in the app).

### 8.3 Slow query detection

`SLOW_QUERY_MS` env (default 200ms). Queries over threshold log at `warn` with reduced stack + statement + duration. Request is not blocked.

### 8.4 Connection pool metrics

- **Postgres:** metrics from `postgres` driver. Expose `/api/health/db` returning `{ connections, idle, waiting }` optionally.
- **libSQL:** no pool; log file-open time on startup. Single-process for now.

### 8.5 Error attribution

DB error → `RepoError` mapping. Short stack in log, full trace in dev only.

- `connection_error` — retryable.
- `constraint_violation` — not retryable.
- `timeout` — slow, possibly retryable.

### 8.6 Sampling

- Dev: 100% of all queries.
- Production: 100% of errors, 100% of slow queries, 1% of success.

### 8.7 Privacy

PII columns (`email`, `phone`, `api_key`, `ip_address`) are hashed before logging so we can still group by value without exposing it. Hash: SHA-256, first 12 hex chars. Stack traces are limited to `file:line` only.

## 9. Testing, local, CI, seed/snapshot

### 9.1 Test layers

1. **Schema consistency test** — every CI build. Compares `schema.sqlite.ts` and `schema.pg.ts` on table names, column names, types, nullability, defaults, primary keys, foreign keys. Hand-written Vitest helper. CI fails on drift.

2. **Migration apply test** — every CI build. Applies all migrations to fresh DB (sqlite tmpfile, docker postgres). Final assertion: insert a row, query it back, confirm match.

3. **Repo unit tests** — Vitest. Each repo function tested with a real DB (no mock). Setup creates tmp sqlite, runs migrations, seeds fixtures. Coverage target: 80%+ statements in `src/lib/repos/`.

4. **Integration tests** — route-level, run less frequently. Spin up Next.js dev + real DB, call API via `fetch`, assert response + side effect.

### 9.2 Local dev

```bash
# .env.local
DATABASE_DIALECT=sqlite          # or 'pg' to test Postgres
SQLITE_PATH=./data/dev.db
# PG: POSTGRES_URL=postgres://... (optional via docker-compose)
```

`docker-compose.yml` provides Postgres (port 5432) for devs who want to test the Postgres dialect. Adminer and other UIs are intentionally out of scope. Default is sqlite for fast onboarding.

### 9.3 CI

```yaml
# .github/workflows/ci.yml — extend existing
- run: pnpm db:gen              # verify migrations up-to-date
- run: pnpm test:db             # schema consistency + migration apply
- run: pnpm test                # vitest
- services:
  postgres:
    image: postgres:16
    env:
      POSTGRES_PASSWORD: test
- run: pnpm test:db:pg
```

### 9.4 Seed

`scripts/seed.ts` — inserts sample data (admin user, 5 templates, 3 plans) for dev. Idempotent via `ON CONFLICT DO NOTHING`.

### 9.5 Snapshot

- `scripts/snapshot.ts <env>` — export data from current DB to `data/snapshots/<env>-<timestamp>.json`. Excludes sensitive tables: `users.email`, `api_keys`, `payments`, `audit`.
- `scripts/restore.ts <file>` — load into a different DB (e.g. prod → staging for reproducing a bug).

### 9.6 Backup

- **Postgres (Supabase):** Supabase's built-in PITR + daily snapshot. No custom pipeline.
- **libSQL / Turso:** the hosted Turso platform runs its own daily automated backups (visible in Turso dashboard). For local libSQL files, no automated backup is provided; document the manual `sqlite3 .dump` workflow in `docs/runbooks/`.
- A cron route `/api/cron/db-backup` slot in `vercel.json` may be reused.

## 10. Rollout plan

The change is large. Phased:

**Phase 1 (week 1) — Tooling skeleton**
- Add Drizzle, `drizzle-kit`, configs.
- Generate `0000_init.sql` for both dialects from current DBs.
- Schema consistency test in CI.
- No call sites change.

**Phase 2 (week 2) — One slice as pilot**
- Pick `users` + `profiles` as the first repo slice.
- Write `repos/user.ts` + `repos/auth.ts`.
- Migrate `dataGetUser` and friends to import from repos.
- Verify in dev (sqlite) + staging (Postgres).
- Delete shim entries for migrated functions.

**Phase 3 (week 3) — Remaining repos**
- One repo file per session: `subscription`, `prompt`, `template`, `payment`, `team`, `audit`, `like`, `email`.
- Each follow the same pattern: repo file + tests + migrate consumers.

**Phase 4 (week 4) — Observability + finalization**
- Query logging wrapper.
- Slow query detection.
- Snapshot/restore scripts.
- Delete `src/lib/db.ts` and `src/lib/data.ts` shim when all consumers migrated.
- Delete `supabase/schema.sql` only after two successful production deploys.

## 11. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Initial migration drifts from current schema | Use `drizzle-kit pull` to introspect current DBs; spot-check generated SQL against current behavior |
| RLS policies lost or weakened | Defense in depth: keep RLS in PG + app-layer check in repos. Audit before any policy is dropped |
| CI slow with docker postgres | Cache Postgres data dir between runs; consider testcontainers reuse |
| Migration apply failure mid-deploy on prod | Forward-only with down SQL in header; snapshot before prod migration; manual recovery runbook |
| `any` creeping back into consumers | Strict import boundary: `src/lib/repos/*` may not import from `@/lib/db` directly except via `getDb()`. Lint rule enforces this |
| Type drift between two schemas | Schema consistency test on every CI build |
| Snapshot leaks PII | Snapshot script explicitly excludes sensitive tables; integration test verifies |

## 12. Open questions

- Confirm whether the cron route `/api/cron/db-backup` is currently registered in `vercel.json` (so we know whether to repurpose it or add a new one).
- Confirm whether Sentry is currently configured anywhere in the app (so query errors can attach to existing tracing rather than introducing a new tool).
- Confirm whether a `docker-compose.yml` already exists at the repo root or needs to be added.
- Confirm the existing `supabase/schema.sql` policies list (so we can enumerate which RLS policies to preserve verbatim versus which are redundant with app-layer checks).

## 13. Success criteria

- All `queryOne`/`queryAll`/`queryRun` calls in `src/lib/db.ts` removed.
- `tsc --noEmit` returns 0 errors.
- All repo functions return `Promise<T>` with no `any` (lint rule).
- Schema consistency test passes for both dialects.
- Migration apply test passes for both dialects.
- Production deploy with a breaking schema change applies without downtime.
- Local dev runs with `DATABASE_DIALECT=sqlite` only.
- CI runs with both sqlite and docker postgres green.

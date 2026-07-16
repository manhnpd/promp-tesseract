# Persistence Tooling Modernization — Implementation Plan

- **Date:** 2026-07-16
- **Spec:** `docs/superpowers/specs/2026-07-16-persistence-design.md`
- **Status:** Draft — ready to start
- **Estimated effort:** ~4 weeks, sequential

## Conventions

- Each task has a unique ID `P<phase>.<seq>` (e.g. `P1.3`).
- Each task lists: file(s) touched, dependencies, acceptance criteria, verification steps.
- Tasks within a phase are sequential unless noted.
- Phases 2-4 require Phase 1 complete. Phase 1 alone is shippable as a value-add (CI guard).

---

## Phase 1 — Tooling skeleton (week 1)

Goal: Drizzle + drizzle-kit wired up. Schema generated from current DBs. CI guards in place. No call site changes yet. Ships as a green-CI improvement.

### P1.1 — Install dependencies

- **Files:** `package.json`, `package-lock.json`
- **Action:** `pnpm add drizzle-orm @libsql/client postgres; pnpm add -D drizzle-kit tsx`
- **Acceptance:** New deps appear in `package.json`. `pnpm install` clean.
- **Verify:** `pnpm ls drizzle-orm drizzle-kit @libsql/client postgres` returns versions.

### P1.2 — Drizzle config files

- **Files:** `drizzle.config.sqlite.ts`, `drizzle.config.pg.ts`
- **Action:** Write two Drizzle Kit configs pointing to `src/lib/db/schema.sqlite.ts` and `src/lib/db/schema.pg.ts`, with `out` set to `drizzle/migrations.sqlite/` and `drizzle/migrations.pg/`.
- **Acceptance:** `pnpm dlx drizzle-kit generate --config drizzle.config.sqlite.ts` runs without error on empty schema.
- **Verify:** Output `drizzle/migrations.sqlite/meta/_journal.json` exists.

### P1.3 — Stub schema files

- **Files:** `src/lib/db/schema.sqlite.ts`, `src/lib/db/schema.pg.ts`
- **Action:** Create empty exports `export const _placeholder = sqliteTable('_placeholder', { id: text('id').primaryKey() });` and pg equivalent. Will be replaced in P1.5.
- **Acceptance:** Both files exist and are valid Drizzle schemas.
- **Verify:** `tsc --noEmit` passes.

### P1.4 — Db client skeleton

- **Files:** `src/lib/db/client.sqlite.ts`, `src/lib/db/client.pg.ts`, `src/lib/db/index.ts`
- **Action:** Factory functions for each dialect, env-driven selection in `index.ts`. Returns Drizzle client; no observability yet.
- **Acceptance:** `getDb()` returns a working client for both `DATABASE_DIALECT=sqlite` and `DATABASE_DIALECT=pg`.
- **Verify:** Manual smoke test calling `getDb().select().from(_placeholder)`.

### P1.5 — Generate initial migration

- **Files:** `drizzle/migrations.sqlite/0000_init.sql`, `drizzle/migrations.pg/0000_init.sql`
- **Action:**
  1. Stand up a local sqlite DB and apply current `ensureSchema()`.
  2. Stand up a local Postgres (docker) and apply current `supabase/schema.sql`.
  3. Run `drizzle-kit pull` against each, then `drizzle-kit generate` to create the initial migration that matches the current state.
  4. Spot-check the generated SQL against known tables and columns.
- **Acceptance:** `0000_init.sql` for both dialects recreates current schema.
- **Verify:** Drop both DBs, apply `0000_init.sql`, then run app smoke tests.

### P1.6 — Schema consistency test

- **Files:** `drizzle/schema-consistency.test.ts`
- **Action:** Vitest that introspects `schema.sqlite.ts` and `schema.pg.ts` and asserts: every table name in sqlite exists in pg with the same column names, types are compatible per the mapping table in spec §5.2, primary keys match, foreign keys match.
- **Acceptance:** Test passes against current schemas.
- **Verify:** `pnpm test:db` runs the test in CI.

### P1.7 — Migration apply test

- **Files:** `drizzle/migration-apply.test.ts`
- **Action:** Vitest that creates a fresh sqlite tmpfile and a docker postgres, applies all migrations from `0000`, then inserts/selects a row to confirm tables are usable.
- **Acceptance:** Test passes for both dialects.
- **Verify:** `pnpm test:db` runs the test in CI.

### P1.8 — Wire CI

- **Files:** `.github/workflows/ci.yml`
- **Action:** Add `pnpm db:gen` and `pnpm test:db` steps. Add `services.postgres` for the pg path.
- **Acceptance:** CI green on the new steps; existing steps still pass.
- **Verify:** Push a branch and observe CI.

**Phase 1 exit criteria:** `pnpm db:gen` runs; schema consistency test passes; migration apply test passes for both dialects; CI green. No call sites changed. Branch shippable.

---

## Phase 2 — Pilot slice: user + auth (week 2)

Goal: First end-to-end typed slice. Proves the repo pattern. Migrates 2 of ~10 repo files. Establishes the shim-removal workflow.

### P2.1 — Define shared types

- **Files:** `src/lib/db/schema.types.ts`
- **Action:** `export type User = InferSelectModel<typeof sqliteUsers>;` (and equivalent for pg). Both files' User must be type-identical.
- **Acceptance:** `User` from `schema.types.ts` is importable and shape-checked.
- **Verify:** TypeScript compiler check on a smoke test.

### P2.2 — Repo: user

- **Files:** `src/lib/repos/user.ts`, `src/lib/repos/user.test.ts`
- **Action:** Implement `getUserById`, `getUserByEmail`, `updateProfile` per spec §7.1.
- **Acceptance:** All 3 functions have tests. Test uses real sqlite DB. `tryConsumeTokens` not in scope here.
- **Verify:** `pnpm test src/lib/repos/user.test.ts`.

### P2.3 — Repo: auth

- **Files:** `src/lib/repos/auth.ts`, `src/lib/repos/auth.test.ts`
- **Action:** Implement `getUserBySession` (replaces `dataGetUserBySession` semantics).
- **Acceptance:** Tests cover happy path + missing session + invalid session.
- **Verify:** `pnpm test src/lib/repos/auth.test.ts`.

### P2.4 — RepoError

- **Files:** `src/lib/db/errors.ts`
- **Action:** Implement `RepoError` class with semantic codes per spec §7.2 rule 3.
- **Acceptance:** Code paths in repos use it; no raw DB errors leak.
- **Verify:** Search codebase for `throw new Error(` in `repos/*.ts`; should be only RepoError.

### P2.5 — Migrate consumers (user + auth)

- **Files:** varies — wherever `dataGetUser` / `dataGetUserBySession` are imported.
- **Action:** Switch consumers to import from `@/lib/repos/user` / `auth`. Remove the corresponding shim lines in `src/lib/data.ts`.
- **Acceptance:** `grep -r "dataGetUser\b" src/` returns zero after migration.
- **Verify:** App boots; auth flows work in dev.

**Phase 2 exit criteria:** User + auth repos have tests; all `dataGetUser*` consumers migrated; shim entries removed; `tsc --noEmit` clean.

---

## Phase 3 — Remaining repos (week 3)

Goal: All repos implemented and tested. Shim fully drained.

For each of: subscription, prompt, template, payment, team, audit, like, email — follow the same task pattern:

### Pn.1 — Repo file

- **Files:** `src/lib/repos/<domain>.ts`, `src/lib/repos/<domain>.test.ts`
- **Action:** Implement functions replacing the equivalent functions in `data.ts`, `admin-queries.ts`, `community-queries.ts`. Permission checks live in repo.
- **Acceptance:** Tests cover happy path + permission denial + edge cases. Coverage ≥80% statements.

### Pn.2 — Migrate consumers

- **Files:** varies
- **Action:** Switch all consumers; remove shim lines.
- **Acceptance:** `grep -r "from '@/lib/data'" src/` no longer shows the migrated function.

**Order within phase (sequential):** subscription → prompt → template → payment → team → audit → like → email. This order matches data flow dependencies (subscription gates others).

**Phase 3 exit criteria:** All repo files exist with tests. `src/lib/data.ts` either empty or deleted. `tsc --noEmit` clean. App boots in dev (sqlite) and against local Postgres.

---

## Phase 4 — Observability + finalization (week 4)

Goal: Query logging, slow-query detection, snapshot/restore. `src/lib/db.ts` deleted. `supabase/schema.sql` removed only after two prod deploys.

### P4.1 — Observability wrapper

- **Files:** `src/lib/db/observability.ts`
- **Action:** Wrap Drizzle client to log every query per spec §8.2. Hash PII columns with SHA-256 first 12 hex (spec §8.7). Sampling 1% success / 100% error / 100% slow.
- **Acceptance:** Logs visible in dev. Slow query threshold respected.
- **Verify:** `pnpm dev` and observe log output; trigger a slow query (e.g. `SELECT * FROM users WHERE email LIKE '%@%'` on large table).

### P4.2 — Health endpoint

- **Files:** `src/app/api/health/db/route.ts`
- **Action:** Optional. Returns `{ connections, idle, waiting }` for Postgres when env flag enabled.
- **Acceptance:** Returns 200 with metrics; 503 when DB unreachable.
- **Verify:** `curl http://localhost:3000/api/health/db`.

### P4.3 — Snapshot script

- **Files:** `scripts/snapshot.ts`, `scripts/restore.ts`
- **Action:** Per spec §9.5. Excludes sensitive tables. JSON format versioned.
- **Acceptance:** Snapshot of staging DB can be restored into a fresh sqlite without errors. No PII in output.
- **Verify:** Inspect output JSON for `email`, `api_key`, etc. — should be absent.

### P4.4 — Seed script

- **Files:** `scripts/seed.ts`
- **Action:** Per spec §9.4. Idempotent. Creates admin user, 5 templates, 3 plans.
- **Acceptance:** Runs twice in a row without duplicating rows.
- **Verify:** Run twice, count rows before/after.

### P4.5 — Runbook

- **Files:** `docs/runbooks/db-backup.md`
- **Action:** Document the manual sqlite backup procedure. Note Supabase PITR + Turso's automated backups.
- **Acceptance:** Readable, actionable.
- **Verify:** Follow it end-to-end on a sample DB.

### P4.6 — Delete legacy files

- **Files:** `src/lib/db.ts`, `supabase/schema.sql`, `src/lib/data.ts`
- **Action:** Delete each only after all consumers migrated (P3 done) and at least 2 successful prod deploys. `supabase/schema.sql` deletion requires explicit user approval.
- **Acceptance:** `grep -r "from '@/lib/db'" src/` returns zero (except `getDb` from `db/index.ts`).
- **Verify:** App boots, deploy succeeds.

### P4.7 — Lint rule for repo boundary

- **Files:** `eslint.config.mjs`
- **Action:** Custom rule (or `no-restricted-imports`): files under `src/lib/repos/*` may not import directly from `@/lib/db/schema.sqlite` or `schema.pg` — they must go through `@/lib/db`.
- **Acceptance:** Violations fail lint.
- **Verify:** Try to import and run `pnpm lint`.

**Phase 4 exit criteria:** All observability in place. Snapshot/seed/backup scripts work. `src/lib/db.ts` deleted. Lint rule enforces repo boundary. Two prod deploys with no rollbacks.

---

## Risks tracked from spec §11

| Risk | Owner task | Status |
|---|---|---|
| Initial migration drift | P1.5 | mitigations in P1.5 acceptance |
| RLS policies lost | P2 / P3 + P4.6 (audit before any drop) | tracked |
| CI slow with docker | P1.8 (cache) | tracked |
| Migration apply failure on prod | P4.3 snapshot, P4.5 runbook | mitigations after P4.3 |
| `any` creeping back | P4.7 lint rule | enforced |
| Type drift | P1.6 test | enforced |
| PII in snapshot | P4.3 acceptance | enforced |

## Out-of-scope (deferred)

- Single-backend decision (next spec).
- Switching ORM entirely.
- Migrating RLS into app-only (depends on next spec).
- Realtime / Supabase Realtime.
- ORM relations / eager-loading (only basic joins).

## Sign-off

This plan is ready to execute. Phase 1 alone is shippable as a CI improvement.

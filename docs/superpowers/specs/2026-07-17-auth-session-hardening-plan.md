# Auth Session Hardening — Implementation Plan

- **Date:** 2026-07-17
- **Spec:** `docs/superpowers/specs/2026-07-17-auth-session-hardening-design.md`
- **Status:** Draft — ready to start
- **Estimated effort:** 1-2 days focused work

## Conventions

- Each task has a unique ID `S3.<phase>.<seq>` (e.g. `S3.1.3`).
- Each task lists: file(s) touched, dependencies, acceptance criteria, verification steps.
- Tasks within a phase are sequential unless noted.
- Phases 2-5 require Phase 1 complete.

---

## Phase 1 — Schema + repo (commit 1)

Goal: new `sessions` table + repo functions. No behavior change.

### S3.1.1 — Sessions schema

- **Files:** `src/lib/db/schema.pg.ts` (add table to existing v2 schema)
- **Action:** Add `sessions` table per spec §4: id uuid PK, user_id BIGINT FK, created_at, last_seen_at, expires_at, revoked_at, ip, user_agent, device_label, rotation_gen. Add partial indexes `(user_id) WHERE revoked_at IS NULL` and `(expires_at) WHERE revoked_at IS NULL`.
- **Acceptance:** Typecheck pass; `drizzle-kit pull` round-trips the new table on a fresh local PG (test: `scripts/init-dev-db.ts` to apply migration, then pull).
- **Verify:** `npx tsc --noEmit` exit 0; `npx vitest run` existing tests still pass.

### S3.1.2 — Sessions repo

- **Files:** `src/lib/repos/session.ts`, `src/lib/repos/session.test.ts`
- **Action:** Export `createSession({ userId, ip, userAgent, deviceLabel })`, `validateSession(id)`, `touchSession(id)`, `revokeSession(id, userId)`, `revokeAllForUser(userId, exceptId?)`, `listActiveSessionsForUser(userId)`. Each function uses Drizzle queries; `touchSession` only updates if `now - last_seen_at > 5 min` (batched writes).
- **Acceptance:** Unit tests pass: 6+ functions, 15+ test cases.
- **Verify:** `npx vitest run src/lib/repos/session.test.ts`

**Phase 1 exit criteria:** Schema + repo + tests pass. No behavior change (nothing calls the new functions yet).

---

## Phase 2 — Cookie contract change (commit 2)

Goal: iron-session cookie now holds `{ sessionId }` only. `getCurrentUser` reads DB.

### S3.2.1 — Update SessionData interface

- **Files:** `src/lib/auth.ts`
- **Action:** Change `interface SessionData { userId?; email?; name?; }` to `{ sessionId?: string }`. The `ensureLocalSession` function no longer takes `email, name` (it does an internal session lookup).
- **Acceptance:** Typecheck pass; no behavior change at runtime yet (we still call `_findById` for now as a fallback).
- **Verify:** `npm run build` exits 0.

### S3.2.2 — validateSession in getCurrentUser

- **Files:** `src/lib/auth.ts`
- **Action:** `getCurrentUser` now: read `sessionId` from cookie, call `validateSession(sessionId)`. If valid, fetch the user via `_findById`. If invalid, return null. Also call `touchSession(sessionId)` for sliding refresh.
- **Acceptance:** Manual test: login → call `/api/auth/me` → returns user. Logout → call `/api/auth/me` → returns null. (Old behavior preserved.)
- **Verify:** manual `curl` test in dev.

### S3.2.3 — Login flows write sessionId

- **Files:** `src/lib/auth.ts`, `src/lib/oauth.ts`
- **Action:** `ensureLocalSession` now: after validating credentials, call `createSession({...})`, set cookie `{ sessionId }`. OAuth callback similar: on success, create session, set cookie.
- **Acceptance:** `curl -i -X POST /api/auth/login` returns `Set-Cookie: pt_session=...`. Subsequent request with that cookie authenticates.
- **Verify:** manual.

**Phase 2 exit criteria:** Cookie holds sessionId, DB row is source of truth. No user-facing change.

---

## Phase 3 — Invalidation on password change (commit 3)

Goal: changing password revokes all other sessions.

### S3.3.1 — SettingsForm password change hook

- **Files:** `src/components/settings/SettingsForm.tsx`
- **Action:** After successful password update in `SettingsForm`, call `revokeAllForUser(userId)` server-side (new API endpoint or direct call from a server action).
- **Acceptance:** Change password → `validateSession(oldSessionId)` returns null on next request → redirect to /login.
- **Verify:** manual.

### S3.3.2 — Server action for password change + revoke

- **Files:** `src/app/api/auth/change-password/route.ts` (new or existing) + `src/lib/auth.ts`
- **Action:** Add server action `changePassword({ oldPassword, newPassword })` that updates `users.password_hash` and calls `revokeAllForUser(userId)`. Returns success.
- **Acceptance:** Server action completes; subsequent requests with old sessionId fail.
- **Verify:** unit test (call directly); manual.

**Phase 3 exit criteria:** Password change invalidates all sessions. User must re-login.

---

## Phase 4 — API endpoints (commit 4)

Goal: server-side endpoints to list and revoke sessions.

### S3.4.1 — GET /api/auth/sessions

- **Files:** `src/app/api/auth/sessions/route.ts`
- **Action:** GET handler. Auth required (use `requireUser`). Call `listActiveSessionsForUser(userId)`. Mark current session with `isCurrent: true` (compare with cookie's sessionId). Mask IP last octet in response.
- **Acceptance:** Authenticated GET returns 200 with `{ current, sessions: [...] }`. Unauthenticated returns 401.
- **Verify:** unit test for the masking logic; manual `curl`.

### S3.4.2 — POST /api/auth/sessions/revoke

- **Files:** `src/app/api/auth/sessions/revoke/route.ts`
- **Action:** POST handler. Auth required. Body `{ sessionId: string }`. Cannot revoke current session (return 400). Calls `revokeSession(sessionId, userId)` where userId comes from current session. Returns count.
- **Acceptance:** Revokes one session. Returns 400 if trying to revoke current. 404 if session not found / not owned.
- **Verify:** manual + unit test.

### S3.4.3 — POST /api/auth/sessions/revoke-all

- **Files:** `src/app/api/auth/sessions/revoke-all/route.ts`
- **Action:** POST handler. Auth required. Calls `revokeAllForUser(userId, currentSessionId)`. Returns count.
- **Acceptance:** Revokes all OTHER sessions. Current session still valid.
- **Verify:** manual + unit test.

**Phase 4 exit criteria:** 3 endpoints functional. Tested manually.

---

## Phase 5 — UI + i18n (commit 5)

Goal: full session management UI at `/settings/sessions`.

### S3.5.1 — SessionsList client component

- **Files:** `src/components/settings/SessionsList.tsx`
- **Action:** Fetches `/api/auth/sessions` on mount. Renders card per session (current first). "Sign out" button per card. "Sign out all other sessions" footer button. Optimistic updates on revoke. Empty/loading/error states. Uses `useT()` for all labels.
- **Acceptance:** Renders list. Click "Sign out" → card disappears, other tab shows logged out. Click "Sign out all" → only current remains.
- **Verify:** manual.

### S3.5.2 — /settings/sessions page

- **Files:** `src/app/settings/sessions/page.tsx`
- **Action:** Server component. Auth required. Renders header + `<SessionsList />` + footer note linking to docs.
- **Acceptance:** Page loads at /settings/sessions (auth required). Shows all sessions.
- **Verify:** manual.

### S3.5.3 — i18n keys

- **Files:** `src/lib/i18n-dict.ts`
- **Action:** Add 11 sessions.* keys × 2 locales (per spec §8).
- **Acceptance:** Build pass, lint pass.
- **Verify:** typecheck.

**Phase 5 exit criteria:** UI functional, all 11 keys translated, manual test passes.

---

## Phase 6 — Cron + deploy

### S3.6.1 — Cron for expired sessions cleanup

- **Files:** `vercel.json` (existing)
- **Action:** Add a daily cron `/api/cron/cleanup-sessions` that deletes sessions with `expires_at < now() - INTERVAL '30 days'`. Implemented in `src/app/api/cron/cleanup-sessions/route.ts`. Secret-protected (Bearer).
- **Acceptance:** Cron defined in `vercel.json`. Route exists and deletes expired sessions.
- **Verify:** manual `curl` with `CRON_SECRET`.

### S3.6.2 — Production deploy + monitor

- **Action:** Push to main, Vercel auto-deploys. Watch logs for 24h. Expect:
  - Some 401s on first deploy (old cookies with `{ userId }` no longer match `{ sessionId }`)
  - Users re-login → new sessionId → all works
- **Acceptance:** After 24h, all users have valid sessions; no unexpected errors.
- **Verify:** Vercel logs dashboard.

---

## Risks tracked from spec §11

| Risk | Owner task | Status |
|---|---|---|
| DB lookup adds latency | S3.1.1 | index on UUID PK, throttled touch |
| last_seen_at write contention | S3.1.2 | throttled to 5 min |
| Concurrent login race | S3.2.3 | each login gets own UUID |
| Old cookies fail after deploy | S3.6.2 | users re-login (acceptable) |
| IP privacy in DB | S3.4.1 | mask last octet in response |
| Session table grows unbounded | S3.6.1 | daily cron cleanup |

## Out-of-scope (deferred)

- Email change verification flow (sub-project B — auth UX flows)
- Admin force-logout (admin tooling sub-project)
- Anomaly detection (observability sub-project)
- Multi-factor auth (defer until needed)

## Sign-off

Plan is ready. 6 phases, ~16 tasks. Each phase = 1 commit. All phases can land in 1 PR.

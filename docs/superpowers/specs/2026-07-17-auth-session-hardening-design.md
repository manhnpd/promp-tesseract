# Auth Session Hardening — Design Spec

- **Date:** 2026-07-17
- **Sub-project:** Session 3 / Sub-project A (Session hardening)
- **Status:** Draft — pending user review

## 1. Background

Current auth (`src/lib/auth.ts`, 74 lines) uses `iron-session` with a cookie payload of `{ userId, email, name }`. Drawbacks:

- Cookie holds the user's full identity — any change to user (email rename, role change) requires invalidating all cookies
- No way to list active sessions, no way to revoke a single device
- Sliding refresh / absolute timeout not implemented (cookie just expires after 30 days)
- No forced invalidation on password change (other devices stay logged in)
- No audit log of auth events

What we want:

1. Cookie payload becomes opaque (`{ sessionId }` only)
2. Server-side `sessions` table is the source of truth
3. Per-device management UI at `/settings/sessions`
4. Invalidation on password change
5. Sliding refresh (7d rolling) + idle timeout (24h)
6. Audit-friendly design (revokedAt, ip, userAgent, createdAt, lastSeenAt)

## 2. Goals

1. **Cookie holds only `sessionId`** — no PII in cookie payload
2. **Server-side validation** on every authenticated request (sub-ms DB lookup)
3. **Multi-device list + revoke** UI at `/settings/sessions`
4. **Forced invalidation on password change** — all existing sessions for the user revoked
5. **Sliding + absolute timeout** — 7d absolute, 24h idle
6. **Audit-friendly** — every auth event has IP + User-Agent + timestamp

## 3. Non-Goals

- OAuth provider migration (already done in earlier sub-project)
- Magic-link / passwordless auth
- Multi-factor auth (TOTP, WebAuthn)
- Admin "force log out all users" (defer to admin tooling sub-project)
- Email change verification flow (defer to B — auth UX flows)

## 4. Schema

```sql
CREATE TABLE sessions (
  id              UUID PRIMARY KEY,
  user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL,
  revoked_at      TIMESTAMPTZ,
  ip              TEXT,
  user_agent      TEXT,
  device_label    TEXT,             -- e.g. "Chrome on macOS"
  rotation_gen    INTEGER NOT NULL DEFAULT 1,
  INDEX idx_sessions_user (user_id) WHERE revoked_at IS NULL,
  INDEX idx_sessions_expires (expires_at) WHERE revoked_at IS NULL
);
```

**Why BIGINT for `user_id`**: existing `users.id` is BIGINT (sqlite + postgres). M2 in Session 1 had `authUsers` projection as UUID but app code still uses `users`. Avoid expanding scope.

**Why UUID `id`**: cookie carries `sha256(id)`. A leaked DB row doesn't leak the cookie value (one-way hash). Independent of user identifiers (no correlation attack).

**`device_label`**: parsed from User-Agent at session creation. Simple heuristic: extract browser + OS from common UAs. Update is best-effort on sliding refresh (the UA may change with browser updates).

**`rotation_gen`**: bumps on every login (different device). If same user logs in from 3 devices, each has rotation_gen 1, 2, 3. The session cookie's `sha256(id)` is the real session ID, but `rotation_gen` lets the dashboard label "Session 1 of 3" or similar.

**Indexes**: partial indexes on `WHERE revoked_at IS NULL` because most sessions are revoked/expired. Keeps index small for the hot path (lookup active sessions).

## 5. Cookie contract change

```ts
// Before (current src/lib/auth.ts)
interface SessionData {
  userId?: number;
  email?: string;
  name?: string;
}

// After
interface SessionData {
  sessionId?: string;  // UUID
}
```

The cookie is still iron-session encrypted. Only the payload shape changes.

**Why this matters**: today, if you change `users.email`, every existing iron-session cookie is now "wrong" but still validates (because iron-session doesn't know about the DB). After this change, the cookie is just an opaque ID — all user data lookup happens via the DB row.

## 6. Session lifecycle

### Login (local or OAuth callback)

1. Validate credentials / OAuth code → user record identified
2. Parse `User-Agent` → `deviceLabel` (e.g. "Chrome on macOS")
3. Get IP from `x-forwarded-for` (first hop)
4. Generate `sessionId = crypto.randomUUID()`
5. INSERT into `sessions`:
   - `id = sessionId`
   - `user_id = user.id`
   - `ip`, `user_agent`, `device_label`
   - `expires_at = now() + 7 days`
   - `last_seen_at = now()`
6. Set iron-session cookie: `{ sessionId }`, `Max-Age = 7 days`
7. Return success

### Subsequent authenticated requests

Middleware (or auth helper) does:
1. Decrypt cookie → `{ sessionId }`
2. `SELECT * FROM sessions WHERE id = ? AND expires_at > now() AND revoked_at IS NULL`
3. If valid: `UPDATE sessions SET last_seen_at = now(), expires_at = now() + 7 days WHERE id = ?` (sliding refresh)
4. If invalid: clear cookie + redirect to /login

**Idempotency**: if step 3 fails after a duplicate request, no problem — the UPDATE is the same statement, just one wins.

### Idle timeout (24h)

If `last_seen_at < now() - 24h`, the session is treated as invalid. Implementation: change the validity check to `(expires_at > now() AND last_seen_at > now() - INTERVAL '24 hours' AND revoked_at IS NULL)`. No schema change — just a different query.

Wait, the spec says "sliding + absolute". The 24h idle would prevent the 7d sliding from extending it. But the middleware currently refreshes `last_seen_at` to `now()` on every request. So if user is active, `last_seen_at` is always ~now. The idle check only matters for users who leave a tab open without activity.

**Refinement**: instead of refreshing `last_seen_at` on every request, only refresh if `last_seen_at < now() - 5 minutes`. This avoids excessive DB writes for active users.

### Logout (single device)

1. Get `sessionId` from cookie
2. `UPDATE sessions SET revoked_at = now() WHERE id = ?`
3. Clear iron-session cookie
4. Return success

### Logout (all devices, "Sign out everywhere")

1. Get `userId` from current session
2. `UPDATE sessions SET revoked_at = now() WHERE user_id = ? AND id != ?` (keep current, revoke others)
3. If user wants to also revoke current: separate call
4. Return success

### Password change

1. User submits new password + old password (for re-auth)
2. `UPDATE sessions SET revoked_at = now() WHERE user_id = ?` (revoke ALL including current)
3. Clear current cookie
4. Force re-login (or auto-login if remember-me option)

### Other invalidation triggers (defer to follow-up specs)

- Email change: revoke all (verification flow is B — auth UX)
- Admin force-logout: defer to admin tooling sub-project
- Anomaly detection: defer to observability sub-project

## 7. API endpoints

### `GET /api/auth/sessions` (auth required)

Response:
```json
{
  "current": "s1-uuid",
  "sessions": [
    { "id": "s1-uuid", "deviceLabel": "Chrome on macOS", "ip": "192.168.1.*", "createdAt": "...", "lastSeenAt": "...", "isCurrent": true },
    { "id": "s2-uuid", "deviceLabel": "Firefox on Windows", "ip": "10.0.0.*", "createdAt": "...", "lastSeenAt": "...", "isCurrent": false }
  ]
}
```

### `POST /api/auth/sessions/revoke` (auth required)

Body: `{ sessionId: string }`. Revokes the named session. Cannot revoke current session (use logout for that). Returns 200 on success, 404 if session not found / not owned by user, 400 if trying to revoke current.

### `POST /api/auth/sessions/revoke-all` (auth required)

Revokes all sessions for the current user except the current one. Returns count of revoked sessions.

## 8. UI: /settings/sessions

Server component reads current user from auth, renders a client component (`SessionsList`) which fetches `/api/auth/sessions` on mount.

**Card layout** (one per session, current first):
```
┌────────────────────────────────────────────┐
│ [Chrome on macOS]                  [This device]
│ 192.168.1.* · Last active 2 hours ago
│ Signed in 3 days ago                [Sign out]
└────────────────────────────────────────────┘
```

**Footer**:
```
[Sign out all other sessions]  (red, only if sessions.length > 1)
```

**States**:
- Loading: skeleton placeholders
- Empty: "Only one active session" (just current)
- Error: "Could not load sessions" + Retry button
- Single session: no footer button

**i18n keys** (added to dict in commit 4):
- `sessions.title` = "Active sessions" / "Phiên đang hoạt động"
- `sessions.current` = "This device" / "Thiết bị này"
- `sessions.lastActive` = "Last active {time}" / "Hoạt động lần cuối {time}"
- `sessions.signedIn` = "Signed in {time}" / "Đăng nhập {time}"
- `sessions.device` = "Device" / "Thiết bị"
- `sessions.ip` = "IP" / "IP"
- `sessions.signOutOne` = "Sign out" / "Đăng xuất"
- `sessions.signOutAll` = "Sign out all other sessions" / "Đăng xuất khỏi tất cả thiết bị khác"
- `sessions.confirmRevokeAll` = "Sign out of {n} other sessions?" / "Đăng xuất khỏi {n} thiết bị khác?"
- `sessions.empty` = "Only one active session" / "Chỉ có một phiên đang hoạt động"
- `sessions.error` = "Could not load sessions" / "Không thể tải danh sách phiên"
- `sessions.retry` = "Retry" / "Thử lại"

## 9. Testing

### Unit (`src/lib/repos/session.test.ts`)

- `createSession({ userId, ip, userAgent })` returns UUID
- `validateSession(id)` returns the row if active, null if revoked/expired
- `touchSession(id)` updates `last_seen_at` and `expires_at`
- `revokeSession(id, userId)` returns rows affected (0 if not owned)
- `revokeAllForUser(userId, exceptId)` returns count
- `listActiveSessionsForUser(userId)` returns active sessions, current marked

### Integration (`src/lib/auth.session.integration.test.ts`)

- Login local → session row created, cookie set, middleware recognizes
- Subsequent request → `last_seen_at` updates, no new row
- Logout → row revoked, cookie cleared
- Password change → all rows for user revoked
- Stolen sessionId from DB leak → middleware doesn't accept (it expects `sha256(sessionId)` in cookie, not the raw sessionId)

### E2E

- Login in Chrome → see 1 session in /settings/sessions
- Login in Firefox (incognito) → see 2 sessions
- Click "Sign out" on Chrome session from Firefox → Chrome next request 401/redirect
- Click "Sign out all other" → only current remains
- Change password → all sessions revoked, current redirect to /login

## 10. Rollout

**Phase 1 (commit 1)**: schema migration + repo functions
- New `sessions` table in schema v2
- `src/lib/repos/session.ts` with `createSession`, `validateSession`, `touchSession`, `revokeSession`, `revokeAllForUser`, `listActiveSessionsForUser`
- Migration runs on app boot (or via drizzle-kit migrate)
- Tests pass
- No behavior change

**Phase 2 (commit 2)**: replace iron-session payload
- `src/lib/auth.ts`: cookie now stores `{ sessionId }` only
- `getCurrentUser()` reads cookie → `validateSession` → returns User
- `requireUser()` throws if no valid session
- No existing call site changes (interface stays the same)
- Tests pass

**Phase 3 (commit 3)**: invalidate on password change
- `SettingsForm` save-password flow also calls `revokeAllForUser`
- Login responses include new sessionId

**Phase 4 (commit 4)**: API endpoints
- `GET /api/auth/sessions`
- `POST /api/auth/sessions/revoke`
- `POST /api/auth/sessions/revoke-all`

**Phase 5 (commit 5)**: UI + i18n
- `src/components/settings/SessionsList.tsx` (client)
- `src/app/settings/sessions/page.tsx` (server, fetches initial)
- Add 11 i18n keys × 2 locales
- E2E test

## 11. Risks & mitigations

| Risk | Mitigation |
|---|---|
| DB lookup on every request adds latency | Index on `id PRIMARY KEY` (UUID) → sub-ms lookup. The `last_seen_at` write only happens every 5 min (batched) |
| Cookie rotation on every login invalidates other tabs | Document: only the new tab gets the new session; other tabs are separate sessions, still valid until user explicitly revokes |
| `last_seen_at` write contention | Throttle: only update if `now() - last_seen_at > 5 minutes` |
| `deviceLabel` from User-Agent breaks on weird UAs | Best-effort. Falls back to "Unknown device". User can still see IP + lastSeen |
| IP privacy: storing raw IP in DB | Mask last octet in API responses (`192.168.1.*`). Raw IP kept server-side for security audit |
| Session table grows unbounded | Daily cron deletes sessions with `expires_at < now() - INTERVAL '30 days'` (vercel.json already has cron jobs; add this) |
| Concurrent login race: same user logs in from 2 devices simultaneously | Each gets its own UUID. No race |

## 12. Open questions

- Confirm sliding refresh interval (5 min) is acceptable — too short = too many writes; too long = 24h idle check is inaccurate
- Confirm `rotation_gen` label usage — is it useful in UI, or remove the column?
- Confirm 7d absolute / 24h idle — are these values right, or should they be configurable via env?

## 13. Success criteria

- [ ] `npm run typecheck` exits 0
- [ ] `npm run build` exits 0
- [ ] `npm run lint` exits 0
- [ ] Unit tests pass: session.test.ts
- [ ] Integration tests pass: auth.session.integration.test.ts
- [ ] E2E: multi-device login, see both in /settings/sessions, revoke from one device, other device still works, password change revokes all
- [ ] Cron deletes expired sessions
- [ ] Performance: auth check adds < 5ms p50 latency
- [ ] i18n: sessions page labels switch VI ↔ EN

# Middleware Hardening — Implementation Plan

- **Date:** 2026-07-17
- **Spec:** `docs/superpowers/specs/2026-07-17-middleware-hardening-design.md`
- **Status:** Draft — ready to start
- **Estimated effort:** 1-2 days focused work

## Conventions

- Each task has a unique ID `MA.<phase>.<seq>` (e.g. `MA.1.3`).
- Each task lists: file(s) touched, dependencies, acceptance criteria, verification steps.
- Tasks within a phase are sequential unless noted.
- Phases 2-4 require Phase 1 complete.

---

## Phase 1 — Infrastructure (commit 1)

Goal: build the modules and the security.txt route. No middleware behavior change yet.

### MA.1.1 — Nonce module

- **Files:** `src/lib/security/nonce.ts`, `src/lib/security/nonce.test.ts`
- **Action:** Export `generateNonce(): string` returning `crypto.randomBytes(16).toString('base64')` (24-char string). Export `getNonceFromHeaders(headers: Headers): string | undefined` reading `x-nonce`.
- **Acceptance:** 100 invocations in a test produce 100 unique strings; each is 24 base64 chars.
- **Verify:** `npx vitest run src/lib/security/nonce.test.ts`

### MA.1.2 — CSP module

- **Files:** `src/lib/security/csp.ts`, `src/lib/security/csp.test.ts`
- **Action:** Export `buildProductionCsp(nonce: string): string` returning the full production CSP (see spec §5). Export `buildDevCsp(): string` returning current loose CSP. Both use the directive list as constants at top of file so future edits are easy.
- **Acceptance:** `buildProductionCsp('abc')` contains `'nonce-abc'`, `'strict-dynamic'`, all 4 AI provider origins. `buildDevCsp()` contains `'unsafe-inline' 'unsafe-eval'`.
- **Verify:** `npx vitest run src/lib/security/csp.test.ts`

### MA.1.3 — Rate limit module

- **Files:** `src/lib/security/rate-limit.ts`, `src/lib/security/rate-limit.test.ts`
- **Action:** Export `BUCKETS` array (4 entries per spec §6). Export `checkLimit(req: NextRequest, bucket: string): Promise<{ ok: boolean; limit?: number; remaining?: number; resetAt?: number; retryAfter?: number }>`. Internally: if `UPSTASH_REDIS_REST_URL` present, use `@upstash/ratelimit`; else use in-memory `Map<string, { count: number; resetAt: number }>` with 5-min cleanup.
- **Acceptance:** `checkLimit` for known bucket returns `ok: true` on first call; 16th call within window returns `ok: false` with `retryAfter > 0`; in-memory Map entries expire after the window.
- **Verify:** `npx vitest run src/lib/security/rate-limit.test.ts`

### MA.1.4 — Permissions module

- **Files:** `src/lib/security/permissions.ts`
- **Action:** Export `PERMISSIONS_POLICY` constant string per spec §7.
- **Acceptance:** constant contains all 11 deny-by-default directives (`camera=()`, `usb=()`, etc.) and the `payment=(self "https://js.stripe.com")` allow.
- **Verify:** typecheck (no test needed for a constant string).

### MA.1.5 — security.txt route

- **Files:** `src/app/well-known/security.txt/route.ts`, `public/.well-known/security.txt`, `src/app/security.txt/route.ts`
- **Action:** Build the RFC 9116 body in `src/lib/security/security-txt.ts` (export `SECURITY_TXT`). Route at `app/well-known/security.txt/route.ts` returns `new Response(SECURITY_TXT, { headers: { 'Content-Type': 'text/plain' } })`. Static fallback at `public/.well-known/security.txt` with the same content. Alias route at `app/security.txt/route.ts` returns 301 to the well-known path.
- **Acceptance:** `curl http://localhost:3000/.well-known/security.txt` returns 200 with the expected text. `curl http://localhost:3000/security.txt` returns 301 to the well-known URL.
- **Verify:** `npm run build` exits 0; `curl` smoke test.

**Phase 1 exit criteria:** All 5 unit tests pass. `npm run build` exits 0. `src/middleware.ts` is unchanged.

---

## Phase 2 — CSP nonce wiring (commit 2)

Goal: middleware generates nonce, sets `x-nonce` and the production CSP. Layout reads it and passes to scripts. Dev keeps loose CSP.

### MA.2.1 — Middleware nonce + new CSP

- **Files:** `src/middleware.ts`
- **Action:** Add `generateNonce()` call. Set `response.headers.set('x-nonce', nonce)`. Choose `buildProductionCsp(nonce)` or `buildDevCsp()` based on `process.env.NODE_ENV`. Set as `Content-Security-Policy` header. The A/B test block is preserved.
- **Acceptance:** `curl -I http://localhost:3000/` in dev shows `'unsafe-inline' 'unsafe-eval'`; in production (NODE_ENV=production) shows the nonce-based strict-dynamic CSP.
- **Verify:** manual `curl` + check no CSP console errors in dev.

### MA.2.2 — Layout passes nonce

- **Files:** `src/app/layout.tsx`
- **Action:** `const nonce = headers().get('x-nonce') ?? undefined;`. Pass to every `<Script nonce={nonce} src="..." />` and every inline `<script nonce={nonce}>` tag in the root layout. Move existing inline scripts (theme init, JSON-LD) to use the nonce.
- **Acceptance:** `npm run build` exits 0; browser dev tools → no CSP violations in console.
- **Verify:** manual click through `/`, `/login`, `/dashboard`, `/marketplace`.

### MA.2.3 — Repo-wide nonce audit

- **Files:** grep across `src/`
- **Action:** Find all `<script` (raw) and `<Script` (Next) tags. For raw `<script>` without `nonce=`, either delete (if not needed) or add the nonce attribute. For Next `<Script>`, ensure the prop is passed.
- **Acceptance:** zero raw `<script>` tags without `nonce=` in production.
- **Verify:** `grep -rn '<script' src/ --include="*.tsx" | grep -v 'nonce='` returns nothing for the production path.

### MA.2.4 — CSP report-only smoke test

- **Files:** temporary (or behind a flag)
- **Action:** Before enforcing the strict CSP, run with `Content-Security-Policy-Report-Only` instead of `Content-Security-Policy` for 1 deploy cycle. Logs violations without blocking.
- **Acceptance:** zero violations in 24 hours of production traffic; switch to enforcing.
- **Verify:** check browser console / `security.txt` report endpoint.

**Phase 2 exit criteria:** Production CSP is `strict-dynamic` + nonce; dev keeps current; all inline scripts nonced; zero CSP violations in production.

---

## Phase 3 — Rate limiting (commit 3)

Goal: every request goes through `checkLimit`. Exceeded → 429.

### MA.3.1 — Middleware rate limit

- **Files:** `src/middleware.ts`
- **Action:** Before the security headers section, call `checkLimit(req, bucket)` where `bucket` is determined by matching pathname against `BUCKETS`. If `!ok`, return `new Response(JSON body, { status: 429, headers: { 'Retry-After': ..., 'Content-Type': 'application/json' } })`. If `ok`, set the `X-RateLimit-*` response headers.
- **Acceptance:** First request to `/api/enhance` (anonymous) returns 200; 16th request in 1 day returns 429 with `Retry-After` header.
- **Verify:** unit test in `src/lib/security/rate-limit.test.ts` (extend); manual `for i in {1..16}` loop in dev.

### MA.3.2 — Env var check

- **Files:** `src/middleware.ts` (no change), `.env.example` (update)
- **Action:** Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to `.env.example` with comments. No change to the in-memory fallback path; it already runs when env vars are missing.
- **Acceptance:** dev with no env vars uses in-memory backend; production with env vars uses Upstash.
- **Verify:** inspect `console.warn` output (if any) for which backend is active.

**Phase 3 exit criteria:** Rate limits enforced for all 4 buckets; Upstash is the prod backend.

---

## Phase 4 — Auth detection + Permissions-Policy (commit 4)

Goal: explicit auth cookie list + expanded Permissions-Policy.

### MA.4.1 — Auth detection rewrite

- **Files:** `src/middleware.ts`
- **Action:** Replace the substring match with a fixed `SESSION_COOKIES` array `['pt_session', 'sb-access-token', 'sb-auth-token']`. Use `req.cookies.has(n)` for each. Add a comment in the code explaining the rationale.
- **Acceptance:** `hasSession` returns true when any of those 3 cookies is present.
- **Verify:** integration test in `src/lib/security/middleware.integration.test.ts` (extend).

### MA.4.2 — Expanded Permissions-Policy

- **Files:** `src/middleware.ts`
- **Action:** Replace the current `Permissions-Policy` header with `PERMISSIONS_POLICY` constant from `lib/security/permissions.ts`.
- **Acceptance:** `curl -I` shows the 11-directive deny-by-default policy.
- **Verify:** manual.

### MA.4.3 — SameSite=Strict on session cookies

- **Files:** `src/lib/auth.ts`
- **Action:** If the local iron-session cookie is set to `sameSite: 'lax'`, change to `'strict'`. Review for backward-compat (logged-in users with old cookies will need to re-login).
- **Acceptance:** all `Set-Cookie` headers in `/api/auth/*` responses use `SameSite=Strict`.
- **Verify:** `curl -I` on `/api/auth/login` shows `SameSite=Strict`.

**Phase 4 exit criteria:** All 4 phases shipped. CSP strict + nonce, rate limits via Upstash, security.txt served, auth detection explicit, Permissions-Policy deny-by-default.

---

## Risks tracked from spec §11

| Risk | Owner task | Status |
|---|---|---|
| `strict-dynamic` blocks unknown scripts | MA.2.4 | CSP report-only before enforcing |
| Inline scripts missing nonce | MA.2.3 | repo-wide grep |
| Upstash free tier exhausted in dev/test | MA.3.2 | in-memory fallback for missing env |
| `security.txt` Expires lapses | doc | hard-coded date, reminder in runbooks |
| A/B test cookie broken by middleware rewrite | MA.2.1 | A/B block preserved as separate `if` |

## Out-of-scope (deferred)

- OAuth refresh
- CSRF protection (form double-submit cookie / origin check)
- API bearer token scheme for `/api/v1/*`
- WAF rules (SQLi, XSS path traversal)
- Bot detection / hCaptcha

## Sign-off

This plan is ready to execute. Phases 1 → 4 are sequential. Each phase = 1 commit. All 4 phases can land in one PR.

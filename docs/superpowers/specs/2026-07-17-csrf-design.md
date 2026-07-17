# CSRF Protection — Design Spec

- **Date:** 2026-07-17
- **Sub-project:** B of 5 in the Security Surface decomposition
- **Status:** Draft — pending user review
- **Related:** Session 2A middleware-hardening spec (already deployed)

## 1. Background

`src/middleware.ts` (deployed in Session 2A) sets CSP, HSTS, Permissions-Policy, and rate limits. It does not currently defend against Cross-Site Request Forgery (CSRF): a malicious `attacker.com` form could submit a state-changing POST to `promp-tesseract.app/api/...` and the browser would automatically attach the user's `pt_session` cookie.

Defenses that already exist (no action needed):
- `SameSite=lax` on the iron-session cookie (limits simple form-POST CSRF but not all vectors; e.g. top-level navigation with method=POST in some browsers is still allowed)
- `state` parameter in the OAuth flow (`src/lib/oauth.ts`) protects the callback URL
- Stripe signs webhooks with `Stripe-Signature` (not session-based)
- `pt_session` cookie is `httpOnly` so JS can't read it directly — but the browser still attaches it to cross-site form posts

What's missing: a defense for non-auth, non-Stripe, non-OAuth state-changing endpoints. Spec for that, below.

## 2. Goals

1. **Reject cross-site form posts** that try to mutate state via the user's authenticated session.
2. **Stay stateless** — no per-session token storage; the same HMAC secret signs and verifies.
3. **Be opt-in for clients** — server endpoints without a CSRF check pass through (for webhooks etc.).
4. **Fail closed** — ambiguous or missing tokens return 403, not 200.

## 3. Non-Goals

- Same-origin XSS → fetch (defense is CSP nonce + Permissions-Policy, already in production).
- Subdomain trust (we don't run multiple subdomains that share cookies).
- CSRF protection for OAuth flows (already handled by `state` param).
- Server-side request signing (HMAC of body) — not needed if request is from a browser; browser CORS handles preflight for `application/json`.

## 4. Architecture

```
┌─────────────────────────────────────────────────────┐
│  Client (form submit / fetch from React)             │
│   1. Call getCsrfHeaders('POST', pathname)            │
│      - if cached token still valid → return cached     │
│      - else → fetch('/api/csrf') (same-origin GET)   │
│      - server returns { token, expiresAt }            │
│   2. fetch(url, {                                  │
│      method: 'POST',                                │
│      headers: { 'Content-Type': 'application/json',  │
│                  ...getCsrfHeaders(...) },            │
│      body: JSON.stringify(data),                     │
│   })                                                │
└─────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────┐
│  Edge middleware (extend src/middleware.ts)          │
│   For state-changing methods:                        │
│   1. Skip if path is in EXEMPT_PATHS                │
│   2. Read X-CSRF-Token header                       │
│   3. Read pt_session cookie                         │
│   4. Recompute expected = HMAC(secret, method+path+session)│
│   5. timingSafeEqual(token, expected)                │
│   6. Mismatch or missing → 403                      │
│   7. Match → continue with rate limit + headers      │
└─────────────────────────────────────────────────────┘
```

**HMAC input format**: `${method}:${pathname}:${sessionId}` — the path includes query string? **No**, only the pathname. Query strings are not part of the CSRF binding (they're often variable and don't affect the server-side handler's intent). Adding `?` later in the URL is fine.

**Why bind to pathname + method**: the token for `/api/foo` (POST) is invalid for `/api/bar` (POST), and a token for GET cannot be reused for POST. The session id is the user's identity binding.

**Secret**: `SESSION_PASSWORD` env var (already 32+ chars in production). Same secret used by iron-session. The HMAC is therefore tied to the same trust root.

## 5. CSRF token endpoint

`src/app/api/csrf/route.ts`:

```ts
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const pathname = '/api/csrf'; // bound to this endpoint
  const token = computeCsrfToken(session.userId, pathname, 'GET');
  return NextResponse.json(
    { token, expiresAt: Date.now() + 5 * 60 * 1000 },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
```

- 5-minute TTL
- `no-store` so intermediaries don't cache
- Same-origin: required (Next.js handles this with CORS config)
- Only GET method, no body
- 401 if no session (don't generate tokens for anonymous)

## 6. Middleware check

`src/lib/security/csrf.ts`:

```ts
const EXEMPT_PATHS = [
  '/api/auth/login',
  '/api/auth/signup',
  '/api/auth/forgot',
  '/api/auth/reset',
  '/api/auth/oauth/',        // OAuth callback has its own `state` param
  '/api/csrf',
  '/api/stripe/webhook',     // Stripe-signed
  '/api/cron/',              // CRON_SECRET bearer
];

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function verifyCsrf(req: NextRequest): { ok: boolean; reason?: string } {
  if (!STATE_CHANGING.has(req.method)) return { ok: true };
  if (EXEMPT_PATHS.some((p) => req.nextUrl.pathname.startsWith(p))) {
    return { ok: true };
  }
  const token = req.headers.get('x-csrf-token');
  const session = req.cookies.get('pt_session')?.value;
  if (!token) return { ok: false, reason: 'missing' };
  if (!session) return { ok: false, reason: 'no_session' };
  const expected = computeCsrfToken(session, req.nextUrl.pathname, req.method);
  if (!timingSafeEqual(token, expected)) {
    return { ok: false, reason: 'mismatch' };
  }
  return { ok: true };
}
```

`src/middleware.ts` adds the check before the rate-limit check (so 403 takes precedence over 429):

```ts
const csrf = verifyCsrf(req);
if (!csrf.ok) {
  return NextResponse.json(
    { error: 'csrf_invalid', reason: csrf.reason },
    { status: 403 },
  );
}
```

## 7. Client integration

`src/lib/client/csrf.ts`:

```ts
const TTL_MS = 5 * 60 * 1000;
let cached: { token: string; expiresAt: number } | null = null;

export async function getCsrfHeaders(
  method: string,
  pathname: string,
): Promise<Record<string, string>> {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return {};
  if (cached && cached.expiresAt > Date.now() + 30_000) {
    return { 'X-CSRF-Token': cached.token };
  }
  // Cache expired or missing — fetch fresh.
  const r = await fetch('/api/csrf', { credentials: 'same-origin' });
  if (!r.ok) throw new Error(`csrf_fetch_${r.status}`);
  const { token, expiresAt } = await r.json();
  cached = { token, expiresAt };
  return { 'X-CSRF-Token': token };
}
```

The 30-second safety margin ensures the token is still valid at the moment the request is sent (clock skew + network latency).

**Migration of existing forms** (in Phase 3): update all `fetch(url, { method: 'POST', ... })` call sites in `src/components/` to first call `getCsrfHeaders(...)` and merge the result into `headers`. Roughly 15-20 call sites based on the Session 1 i18n audit.

## 8. Error handling

| HTTP | Body | Reason |
|---|---|---|
| 401 | `{ error: 'unauthorized' }` | no session (handled by existing auth flow) |
| 403 | `{ error: 'csrf_invalid', reason: 'missing' \| 'mismatch' \| 'no_session' }` | CSRF check failed |
| 403 | `{ error: 'csrf_invalid', reason: 'expired' }` | token TTL exceeded |

**Logging**: each 403 emits one `console.warn` with `pathname`, `method`, `ip`, `reason`. Rate-limit the log itself to 1/IP/min/bucket so a malicious flood doesn't fill logs.

**User-facing**: the client helper throws on `csrf_fetch_401` (no session — should redirect to /login). For 403 the form submit shows a generic error ("Something went wrong, please refresh and try again"); the detailed reason is server-side only.

## 9. Testing

### Unit (`src/lib/security/csrf.test.ts`)

- `computeCsrfToken('s1', '/api/foo', 'POST')` is deterministic and 32+ chars
- Same input → same output; different input → different output
- `verifyCsrf` for a known-matching pair returns `{ ok: true }`
- `verifyCsrf` for mismatched pair returns `{ ok: false, reason: 'mismatch' }`
- `verifyCsrf` for missing token returns `{ ok: false, reason: 'missing' }`
- `verifyCsrf` for missing session returns `{ ok: false, reason: 'no_session' }`
- `verifyCsrf` for GET method returns `{ ok: true }` (skipped)
- `verifyCsrf` for exempt path returns `{ ok: true }` (skipped)

### Integration (`csrf.middleware.integration.test.ts`)

- POST to `/api/auth/logout` with valid session but no token → 403
- POST with valid session and matching token → 200
- POST with valid session and tampered token → 403
- GET to any path → 200 (no CSRF check)
- POST to `/api/stripe/webhook` with valid Stripe signature but no CSRF token → 200 (exempt)

### E2E

- `curl -X POST -H "Cookie: pt_session=..." -H "X-CSRF-Token: {valid}" http://localhost:3000/api/auth/logout` → 200
- `curl -X POST -H "Cookie: pt_session=..." http://localhost:3000/api/auth/logout` (no token) → 403

### Manual / cross-origin

- From a different origin, attempt a form post → browser blocks before reaching the server (CORS / SOP). Server log shows 0 requests from the attack origin.

## 10. Rollout

**Phase 1 (commit 1)**: infrastructure
- `src/lib/security/csrf.ts` (computeCsrfToken, verifyCsrf)
- `src/lib/security/csrf.test.ts`
- No middleware change, no client change

**Phase 2 (commit 2)**: wire middleware + token endpoint
- `src/middleware.ts` adds `verifyCsrf` check (with logging)
- `src/app/api/csrf/route.ts` returns the token
- No client change (existing forms break, will be fixed in Phase 3)

**Phase 3 (commit 3)**: migrate clients
- `src/lib/client/csrf.ts` (getCsrfHeaders + cache)
- Sweep `src/components/**` to add `getCsrfHeaders` to all state-changing fetches
- Manual test: try each form, verify it still works

**Phase 4 (commit 4)**: deploy + monitor
- Push to main, Vercel auto-deploys
- Watch logs for 24h; expect a few false positives from forms that haven't been migrated yet (those will be 403, easy to spot)

## 11. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Forms that haven't been migrated (Phase 3) break with 403 | Phase 2 deploy should be brief; Phase 3 migrates forms before users notice |
| `SESSION_PASSWORD` leak → CSRF tokens forgeable | Already catastrophic (session tokens forgeable too); rotate on incident |
| Token replay if a same-site script can read the network response | Token is in a header the attacker can't read unless they're same-origin; same-origin XSS is the bigger concern (CSP + Permissions-Policy help) |
| Token leaks via Referer header | We don't put tokens in URLs; tokens only in custom header → Referer doesn't carry them |
| HMAC timing attack | `crypto.subtle.timingSafeEqual` (Web Crypto) on Edge; `crypto.timingSafeEqual` on Node — used to compare buffers of equal length |
| Cross-tab: malicious tab on same origin sends request | Defense in depth: future work could add per-tab token if needed |

## 12. Open questions

- `SESSION_PASSWORD` rotation policy: if rotated, all existing tokens become invalid. Users re-login. Document this.
- Confirm `/api/auth/oauth/[provider]/callback` already enforces `state` param (it does — `src/lib/oauth.ts`).
- Confirm no other route expects cross-origin POST (e.g. mobile app or third-party integration). If so, those need API key auth + CSRF exemption.

## 13. Success criteria

- [ ] `npm run typecheck` exits 0
- [ ] `npm run build` exits 0
- [ ] `npm run lint` exits 0
- [ ] Unit tests pass: csrf.test.ts
- [ ] Integration tests pass: csrf.middleware.integration.test.ts
- [ ] E2E: `curl -X POST` with valid token → 200; without → 403
- [ ] Exempted routes still work without token (stripe webhook, /api/csrf, oauth callback)
- [ ] Manual: cross-origin form post from `attacker.com` blocked by browser
- [ ] After 24h of production, zero unexpected 403s in logs

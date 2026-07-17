# Middleware Hardening — Design Spec

- **Date:** 2026-07-17
- **Sub-project:** A of 5 in the Security Surface decomposition
- **Status:** Draft — pending user review
- **Related:** Session 1 persistence spec, Session 2 spec, code in `src/middleware.ts`

## 1. Background

`src/middleware.ts` (74 lines) currently:

- Adds a CSP that still allows `'unsafe-inline' 'unsafe-eval'` (kept for the App Router dev runtime, with a TODO comment to tighten)
- Sets HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy (3 features blocked)
- Gates `/settings`, `/dashboard`, `/batch`, `/api/prompts/private/*`, `/api/v1/keys/*` behind an auth check (looks for `pt_session` cookie or any cookie whose name includes `-auth-token`)
- Sets an A/B variant cookie on `/` (separate concern, stays unchanged)
- Uses an in-memory `Map` for rate limiting (not distributed across Vercel edge instances)

What's missing for production-grade hardening:

1. **CSP**: still has `'unsafe-inline' 'unsafe-eval'`. Inline scripts and event handlers (e.g. `onclick=""`) are allowed.
2. **Rate limit backend**: in-memory only. Two edge instances will each have their own counter.
3. **security.txt**: not exposed at `/.well-known/security.txt`. RFC 9116 is the standard.
4. **Permissions-Policy**: 3 features denied. Should be a deny-by-default list with 8+ entries.
5. **Auth detection**: only looks for the substring `-auth-token` in any cookie name. Cookie name evolution or new auth providers will silently break.

## 2. Goals

1. **Tighten CSP** to nonce-based + `strict-dynamic` for production. Dev runtime keeps the current loose CSP via `NODE_ENV` check.
2. **Distributed rate limiting** via Upstash Redis (already in `package.json`); in-memory fallback for local dev when env vars are missing.
3. **`/.well-known/security.txt`** with disclosure contact, expiry, and language hints. RFC 9116 conformant.
4. **Deny-by-default Permissions-Policy** that blocks all sensors + payment-gates to a small allow-list (Stripe.js only).
5. **Better auth detection** that names the Supabase cookies explicitly and includes a fallback to a session presence check via `pt_session` (the local iron-session cookie).

## 3. Non-Goals

- OAuth refresh, CSRF, API bearer tokens, WAF — all are different sub-projects in the Security Surface decomposition. Tracked in roadmap, not in this spec.
- Bot detection / hCaptcha — different sub-project.
- Logging of rate-limit denials to Sentry — not in scope (existing observability stack already captures console.error).

## 4. Architecture

```
src/
├── middleware.ts              # Updated: add nonce, security headers, rate limit hook
├── lib/
│   └── security/             # NEW directory
│       ├── csp.ts            # buildProductionCsp(nonce), buildDevCsp()
│       ├── nonce.ts          # generateNonce(), getNonceFromHeaders()
│       ├── rate-limit.ts     # Upstash + in-memory backend, BUCKETS config
│       └── permissions.ts    # PERMISSIONS_POLICY string, expand over time
├── app/
│   ├── layout.tsx            # Updated: read x-nonce from headers(), pass to <Script>
│   ├── well-known/
│   │   └── security.txt/
│   │       └── route.ts      # NEW: serves the security.txt content
│   └── (other routes)        # No changes
└── public/
    └── .well-known/
        └── security.txt      # Static fallback (same content as the route)
```

### Per-request data flow

```
Request
  ↓
middleware.ts
  1. Generate nonce (16 random bytes, base64)
  2. Match pathname against PROTECTED_PATHS / PROTECTED_PREFIXES
     - If protected and no auth cookie → 302 /login?next=<path>
  3. Match pathname against BUCKETS for rate limiting
     - If exceeded → 429 with Retry-After
  4. If pathname === '/' and no ab_landing cookie → set ab_landing
  5. Build CSP string (with nonce) → set Content-Security-Policy header
  6. Set x-nonce header (consumed by app/layout.tsx)
  7. Set other security headers (HSTS, X-Frame-Options, etc.)
  8. Set Permissions-Policy header
  ↓
Response
  ↓
app/layout.tsx
  - headers().get('x-nonce') → read nonce
  - Pass nonce to <Script> components and inline <script> tags
```

## 5. CSP nonce mechanism

### Production CSP (built by `buildProductionCsp(nonce)`)

```
default-src 'self';
script-src 'self' 'nonce-{X}' 'strict-dynamic' https://js.stripe.com;
style-src 'self' 'nonce-{X}' 'unsafe-inline';
img-src 'self' data: https: https://*.stripe.com;
font-src 'self' data: https://js.stripe.com;
connect-src 'self' https://api.anthropic.com https://api.openai.com
              https://generativelanguage.googleapis.com
              https://api.stripe.com;
frame-src 'self' https://js.stripe.com https://hooks.stripe.com;
worker-src 'self';
frame-ancestors 'none';
base-uri 'self';
form-action 'self' https://hooks.stripe.com;
```

`strict-dynamic` lets the browser trust scripts loaded transitively by a nonced script. The hash allowlist for AI/Stripe is no longer required (Stripe.js dynamically loads additional chunks).

### Dev CSP (`buildDevCsp()`)

Same as current: keeps `'unsafe-inline' 'unsafe-eval'` so the App Router HMR runtime works. Selected when `NODE_ENV !== 'production'`.

### Layout changes

`app/layout.tsx` reads `x-nonce` from `next/headers` and passes to every `<Script>` component:

```tsx
import { headers } from 'next/headers';
import Script from 'next/script';

const nonce = headers().get('x-nonce') ?? undefined;

<Script nonce={nonce} src="https://js.stripe.com/v3/" strategy="afterInteractive" />
```

For any inline `<script>` tag (e.g. theme-init scripts, JSON-LD blocks), add `nonce={nonce}` to the tag. A repo-wide grep catches every `<script` opening to ensure none is left without a nonce.

For inline `style` attributes: `style-src 'unsafe-inline'` is already allowed. No nonce needed for style attributes — only for `<style>` blocks, which the codebase does not have.

## 6. Rate limiting

### Backend selection

- **Production**: `@upstash/ratelimit` with `@upstash/redis`. Uses `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` env vars.
- **Dev (no env vars)**: in-memory `Map<string, { count: number; resetAt: number }>` with 5-minute cleanup. Same interface, so callers don't care.

### Buckets

| Bucket | Path matcher | Limit | Window |
|---|---|---|---|
| `enhance-anon` | `^\/api\/(enhance\|refine\|image-enhance)(\/\|$)` | 15 | 1 day |
| `enhance-auth` | same paths, authenticated | 300 (pro) / 2000 (team) | 1 day |
| `auth-attempt` | `^\/api\/auth\/(login\|signup\|forgot\|reset)(\/\|$)` | 5 | 1 min |
| `api-general` | `^\/api\/` (catch-all) | 60 | 1 min |

Per-IP key: `rl:{ip}:{bucket}`. IP taken from `req.headers.get('x-forwarded-for')?.split(',')[0]` or fallback to `req.ip` or `'unknown'`.

### Response shape

- Allowed: pass through. Headers `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` (epoch seconds) added.
- Exceeded: `429 Too Many Requests` with body `{ error: 'rate_limited', bucket: '<bucket>', resetAt: <epoch> }` and `Retry-After: <seconds>` header.
- Bypass: header `X-Test-Bypass-RateLimit: 1` skips the check. Only honored when `NODE_ENV !== 'production'`. For E2E tests.

### Auth-aware limit

For `enhance-auth` bucket, the limit value is read from the user's plan. Anonymous (no `pt_session` cookie) requests hit `enhance-anon` instead. The middleware does not do plan lookups; it falls back to the per-IP default and lets the API route reject if the user is over the plan quota (existing behavior in `src/lib/subscriptions.ts`).

## 7. Security headers

### `/.well-known/security.txt` (RFC 9116)

```
Contact: mailto:security@promp-tesseract.app
Contact: https://github.com/manhnpd/promp-tesseract/security/advisories/new
Expires: 2027-12-31T23:59:59z
Preferred-Languages: vi, en
Canonical: https://promp-tesseract.app/.well-known/security.txt
```

Served by a Next.js route handler at `app/well-known/security.txt/route.ts`. Static fallback file at `public/.well-known/security.txt` (same content) in case the route handler is bypassed.

`/security.txt` (no `.well-known` prefix) also serves the same content with a 301 redirect, since some tools probe both paths.

Expiry: hard-coded `2027-12-31T23:59:59z`. A separate commit / cron reminder bumps it every 18 months.

### `Content-Security-Policy` (built in §5)

### `Strict-Transport-Security` (unchanged)

`max-age=63072000; includeSubDomains; preload`

### `Permissions-Policy` (expanded)

```
camera=(), microphone=(), geolocation=(),
payment=(self "https://js.stripe.com"),
usb=(), bluetooth=(), serial=(),
magnetometer=(), gyroscope=(), accelerometer=(),
interest-cohort=()
```

Deny-by-default for sensors; allow `payment` to Stripe origins only. `interest-cohort=()` opts out of FLoC.

### `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`

Unchanged from current implementation.

## 8. Auth detection

Current code:

```ts
const hasSession =
  req.cookies.has('pt_session') ||
  Array.from(req.cookies.getAll()).some((c) => c.name.includes('-auth-token'));
```

The substring match is fragile (catches any cookie with `-auth-token` in the name, including unrelated ones). Replace with:

```ts
const SESSION_COOKIES = ['pt_session', 'sb-access-token', 'sb-auth-token'];
const hasSession = SESSION_COOKIES.some((n) => req.cookies.has(n));
```

Explicit list. Adding a new auth provider means adding one entry here, not relying on substring match.

## 9. Testing

### Unit tests (`src/lib/security/*.test.ts`)

- `csp.test.ts`: `buildProductionCsp('abc')` returns string containing `'nonce-abc'` and `'strict-dynamic'`; `buildDevCsp()` contains `'unsafe-inline'`.
- `nonce.test.ts`: `generateNonce()` returns unique base64 strings of length 24.
- `rate-limit.test.ts`: `BUCKETS` matcher correctly classifies each path; in-memory backend increments and resets correctly; 429 returned when limit exceeded; auth-aware bucket not used for anonymous.

### Integration (`src/lib/security/middleware.integration.test.ts`)

- Spin up a real middleware function with a fake `NextRequest` for each of the 4 protected paths.
- Anonymous request → 302 to `/login?next=<path>` with correct Location header.
- Request with `pt_session` cookie → pass through with all security headers set.
- Request with `sb-access-token` cookie → pass through (new auth detection).
- Request to `/api/enhance` 16 times in 1 minute → first 15 pass, 16th returns 429 with `Retry-After`.

### E2E smoke test

- `npm run build` exits 0.
- `npm run typecheck` exits 0.
- `npm run lint` exits 0.
- Manual: `curl -I https://<prod>` returns all expected headers; toggle dev tools → no CSP errors in console.

## 10. Rollout

Phase 1 (commit 1): infrastructure
- `src/lib/security/` (csp, nonce, rate-limit, permissions modules)
- `src/app/well-known/security.txt/route.ts`
- `public/.well-known/security.txt` static fallback
- Unit tests for csp, nonce, rate-limit
- **No behavior change yet — middleware not yet updated**

Phase 2 (commit 2): wire nonce into CSP
- Update `src/middleware.ts` to generate nonce and set `x-nonce` + new CSP
- Update `src/app/layout.tsx` to read nonce and pass to `<Script>` tags
- Repo-wide grep for inline `<script>` tags that need nonce attribute
- Dev vs prod CSP switch via `NODE_ENV`

Phase 3 (commit 3): rate limit
- Update `src/middleware.ts` to check rate limit on each request
- Add env-var presence check for Upstash fallback

Phase 4 (commit 4): auth detection + Permissions-Policy
- Replace substring match with explicit cookie list
- Expand Permissions-Policy
- Update auth.ts cookie options if needed (SameSite)

Each phase is a separate commit. All phases can land in one PR or split into 4.

## 11. Risks & mitigations

| Risk | Mitigation |
|---|---|
| `'strict-dynamic'` blocks legacy `<script src>` tags we don't know about | Phase 2 is preceded by a CSP report-only mode (1 week in prod) that only reports violations, doesn't enforce |
| Inline scripts missing nonce attribute cause runtime errors | Repo-wide grep in Phase 2; next/script component is already nonced; only raw `<script>` tags need the attribute |
| Upstash free tier (10k req/day) exhausted in dev/test | In-memory fallback in dev; test bypass header for E2E |
| Existing `*-auth-token` substring match breaks for new providers (e.g. Clerk adds new cookie name) | Phase 4 explicit list makes adding a provider a one-line change |
| `security.txt` Expires lapses and tools flag it | Hard-coded date is documented in code; reminder in /docs/runbooks/ |
| A/B test cookie not being set because of route change | A/B test logic is preserved as a separate `if (pathname === '/')` block, untouched by the security changes |

## 12. Open questions

- Confirm `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` env vars are present in Vercel (or add to `.env.example` for dev).
- Confirm `security@promp-tesseract.app` is a real mailbox (or update the spec to a different address).
- Confirm `https://js.stripe.com` and `https://hooks.stripe.com` are the only Stripe origins used; the marketplace VN gateways (`vnpay.vn`, `momo.vn`, etc.) may also need entries if their SDKs are loaded from CDN.

## 13. Success criteria

- [ ] `npm run typecheck` exits 0
- [ ] `npm run build` exits 0
- [ ] `npm run lint` exits 0
- [ ] Unit tests pass: csp, nonce, rate-limit, auth detection
- [ ] Integration tests pass: protected-route gating + rate-limit enforcement
- [ ] Production CSP no longer contains `'unsafe-inline' 'unsafe-eval'`
- [ ] `curl -I https://<prod>` returns all expected security headers
- [ ] `/.well-known/security.txt` returns 200 with valid RFC 9116 content
- [ ] No CSP violations in browser dev tools on `/`, `/login`, `/dashboard`, `/marketplace`
- [ ] Manual rate-limit test: 16th `/api/enhance` in 1 min returns 429

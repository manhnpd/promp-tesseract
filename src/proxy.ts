import { NextResponse, type NextRequest } from 'next/server';
import { AB_COOKIE, pickRandomVariant } from '@/lib/ab';
import { generateNonce } from '@/lib/security/nonce';
import { buildProductionCsp, buildDevCsp } from '@/lib/security/csp';
import { checkLimit } from '@/lib/security/rate-limit';
import { PERMISSIONS_POLICY } from '@/lib/security/permissions';
import { verifyCsrf } from '@/lib/security/csrf';

/**
 * Adds security headers + per-request CSP nonce to every response.
 * Production uses a strict nonce-based CSP; dev keeps the loose
 * CSP so the App Router dev runtime (HMR, fast refresh) works.
 *
 * Next.js 16 renamed the `middleware` file convention to `proxy`.
 * Same semantics — runs before each request — but with a clearer name.
 *
 * Nonce plumbing: the nonce is generated ONCE per request, then forwarded
 * on BOTH request and response headers.
 * - Request headers: Next.js's own bootstrap `<script>` tags (and any
 *   Server Component that reads `headers().get('x-nonce')`) see the
 *   nonce and attach it automatically — that's what makes the strict
 *   production CSP let Next.js's inline scripts through.
 * - Response headers: downstream callers (curl, edge observability) can
 *   confirm the nonce was generated.
 *
 * Without forwarding on the REQUEST, Next.js has no way to know the
 * nonce value when emitting its bootstrap scripts, and the strict CSP
 * silently blocks them → page renders HTML but never hydrates.
 */

const PROTECTED_PATHS = ['/settings', '/dashboard', '/batch'];
const PROTECTED_PREFIXES = ['/api/prompts/private', '/api/v1/keys'];

const IS_PROD = process.env.NODE_ENV === 'production';

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // High #21: skip CSP / rate-limit work for CORS preflight and HEAD probes.
  // Without this, an OPTIONS request from a browser hits the rate-limit
  // bucket and gets 429 instead of the expected 200-with-CORS-headers.
  if (req.method === 'OPTIONS' || req.method === 'HEAD') {
    return NextResponse.next();
  }

  const isProtected =
    PROTECTED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));

  if (isProtected) {
    // Explicit cookie list — substring match was fragile and would
    // silently break when a new auth provider changed cookie names.
    // High #19: also accept the project-specific Supabase cookie
    // sb-<ref>-auth-token (resolved from NEXT_PUBLIC_SUPABASE_URL) so
    // different Supabase projects don't accidentally lock out users.
    const supabaseRef = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').match(
      /^https:\/\/([^.]+)\.supabase\.co/,
    )?.[1];
    const supabaseCookie = supabaseRef ? `sb-${supabaseRef}-auth-token` : null;
    const SESSION_COOKIES = [
      'pt_session',
      'sb-access-token',
      'sb-auth-token',
      ...(supabaseCookie ? [supabaseCookie] : []),
    ];
    const hasSession = SESSION_COOKIES.some((n) => req.cookies.has(n));
    if (!hasSession) {
      // High #8: API routes must return JSON 401, not a 302 to /login —
      // SPAs and SDK clients can't follow the redirect for an API call.
      if (pathname.startsWith('/api/')) {
        return NextResponse.json(
          { error: 'unauthorized', message: 'Login required.' },
          { status: 401 },
        );
      }
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('next', pathname);
      return NextResponse.redirect(url);
    }
  }

  // CSRF check: state-changing methods need a valid X-CSRF-Token
  // header. Safe methods and exempt paths pass through.
  //
  // Log-only mode (Phase 3 migration in progress): when the check
  // fails, log a warning and continue rather than returning 403.
  // This keeps the form migration in src/components/ from breaking
  // every state-changing POST until the migration is complete.
  // Switch to { status: 403 } once all forms call getCsrfHeaders.
  const csrf = await verifyCsrf(req);
  if (!csrf.ok) {
    // High #20: truncate XFF to the first hop so log aggregation tools
    // don't see the entire proxy chain. Full-chain XFF leaks the
    // client's own proxy hops into Vercel log streams.
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '?';
    console.warn(`[csrf] ${csrf.reason} ${req.method} ${pathname} ip=${ip}`);
    // Fall through (log-only). Re-enforce when migration is done:
    // return NextResponse.json(
    //   { error: 'csrf_invalid', reason: csrf.reason },
    //   { status: 403 },
    // );
  }

  // Rate limit: bucketFor() returns null for non-API paths, so the
  // call is a no-op for marketing pages. Exceeded → 429 with JSON
  // body and Retry-After header.
  const limitResult = await checkLimit({ pathname, headers: req.headers });
  if (!limitResult.ok) {
    return NextResponse.json(
      { error: 'rate_limited', bucket: limitResult.bucket, resetAt: limitResult.resetAt },
      {
        status: 429,
        headers: {
          'Retry-After': String(limitResult.retryAfter ?? 60),
          'X-RateLimit-Limit': String(limitResult.limit ?? 0),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(limitResult.resetAt ?? 0),
        },
      },
    );
  }

  // Per-request CSP nonce. Generated once and forwarded on both request
  // and response headers so Next.js can attach it to its bootstrap
  // <script> tags in production (see top-of-file comment).
  const nonce = generateNonce();
  const csp = IS_PROD ? buildProductionCsp(nonce) : buildDevCsp();

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });

  // A/B test variant assignment — landing page only, sticky for 30 days.
  // Sets a cookie on the response so client can read it server-side (no flicker).
  if (pathname === '/' && !req.cookies.has('ab_landing')) {
    const v = pickRandomVariant();
    response.cookies.set(AB_COOKIE, v, {
      maxAge: 30 * 24 * 60 * 60,
      sameSite: 'lax',
      path: '/',
    });
  }

  // Mirror nonce + CSP on the response so downstream callers (curl,
  // edge logs) can see them.
  response.headers.set('x-nonce', nonce);
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', PERMISSIONS_POLICY);
  if (limitResult.limit) {
    response.headers.set('X-RateLimit-Limit', String(limitResult.limit));
    response.headers.set('X-RateLimit-Remaining', String(limitResult.remaining ?? 0));
    response.headers.set('X-RateLimit-Reset', String(limitResult.resetAt ?? 0));
  }
  return response;
}

export const config = {
  // Expanded exclusion list: PWA icons, robots, sitemap, security.txt,
  // .well-known, and the manifest don't need CSP / rate-limit work.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icon|icons|manifest|sw.js|robots.txt|sitemap.xml|\\.well-known|security.txt).*)',
  ],
};

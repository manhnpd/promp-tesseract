import { NextResponse, type NextRequest } from 'next/server';
import { AB_COOKIE, pickRandomVariant } from '@/lib/ab';
import { generateNonce } from '@/lib/security/nonce';
import { buildProductionCsp, buildDevCsp } from '@/lib/security/csp';

/**
 * Adds security headers + per-request CSP nonce to every response.
 * Production uses a strict nonce-based CSP; dev keeps the loose
 * CSP so the App Router dev runtime (HMR, fast refresh) works.
 *
 * Next.js still runs `middleware` on edge; we don't break anything.
 */

const PROTECTED_PATHS = ['/settings', '/dashboard', '/batch'];
const PROTECTED_PREFIXES = ['/api/prompts/private', '/api/v1/keys'];

const IS_PROD = process.env.NODE_ENV === 'production';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isProtected =
    PROTECTED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));

  if (isProtected) {
    const hasSession =
      req.cookies.has('pt_session') ||
      Array.from(req.cookies.getAll()).some((c) => c.name.includes('-auth-token'));
    if (!hasSession) {
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('next', pathname);
      return NextResponse.redirect(url);
    }
  }

  // Add security headers to the response
  const response = NextResponse.next();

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

  // Per-request CSP nonce. Set as x-nonce so app/layout.tsx can
  // pass it to <Script> components and inline <script> tags.
  const nonce = generateNonce();
  response.headers.set('x-nonce', nonce);
  const csp = IS_PROD ? buildProductionCsp(nonce) : buildDevCsp();
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon|manifest|sw.js).*)'],
};

import { NextResponse, type NextRequest } from 'next/server';
import { AB_COOKIE, AB_VARIANTS, pickRandomVariant } from '@/lib/ab';

/**
 * Adds security headers to every response.
 * Next.js still runs `middleware` on edge; we don't break anything.
 */

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://api.anthropic.com https://api.openai.com https://generativelanguage.googleapis.com",
  "worker-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const PROTECTED_PATHS = ['/settings', '/dashboard', '/batch'];
const PROTECTED_PREFIXES = ['/api/prompts/private', '/api/v1/keys'];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isProtected =
    PROTECTED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));

  if (isProtected) {
    const hasSession =
      req.cookies.has('po_session') ||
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

  response.headers.set('Content-Security-Policy', CSP);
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

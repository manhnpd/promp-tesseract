import { cache } from 'react';
import { getIronSession, type IronSession, type SessionOptions } from 'iron-session';
import { cookies } from 'next/headers';
import {
  findUserByEmail as _findByEmail,
  findUserById as _findById,
  hashPassword as _hash,
  verifyPassword as _verify,
} from '@/lib/auth-utils';
import {
  createSession,
  validateSession,
  revokeSession,
  listActiveSessionsForUser,
  type SessionRow,
} from '@/lib/repos/session';

/**
 * Session data. Only `sessionId` is held in the cookie; the
 * server-side `sessions` table is the source of truth.
 */
export interface SessionData {
  sessionId?: string;
}

// High #3: refuse to boot in production with the dev fallback password —
// otherwise a deploy that forgot SESSION_PASSWORD would let any attacker
// who reads this repo forge arbitrary session cookies.
const DEV_SESSION_PASSWORD = 'dev-only-change-me-in-production-please-32chars-min!!';
const SESSION_PASSWORD =
  process.env.SESSION_PASSWORD ??
  (process.env.NODE_ENV === 'production'
    ? (() => {
        throw new Error(
          'SESSION_PASSWORD is required in production. Refusing to boot with the dev fallback.',
        );
      })()
    : DEV_SESSION_PASSWORD);

const sessionOptions: SessionOptions = {
  password: SESSION_PASSWORD,
  cookieName: 'pt_session',
  cookieOptions: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7d absolute (sliding refresh via touchSession)
  },
};

export async function getSession(): Promise<IronSession<SessionData>> {
  const c = await cookies();
  return getIronSession<SessionData>(c, sessionOptions);
}

export interface User {
  id: number;
  email: string;
  name: string | null;
  created_at: string;
}

export const hashPassword = _hash;
export const verifyPassword = _verify;
export const findUserByEmail = _findByEmail;
export const findUserById = _findById;

/**
 * Optional client metadata captured at sign-in time. Callers should
 * pull this from the request headers (`req.headers.get('x-forwarded-for')`
 * and `req.headers.get('user-agent')`) — NOT from the cookie jar, which
 * is what `cookies()` returns and only contains cookies.
 */
export interface SessionClientMeta {
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Create a server-side session row for `email` and stash its id in the
 * iron-session cookie. Callers must pass request headers through `meta`
 * so the `sessions` row carries real IP/UA/device-label data.
 */
export async function ensureLocalSession(
  email: string,
  name?: string,
  meta?: SessionClientMeta,
): Promise<void> {
  const session = await getSession();
  const user = await _findByEmail(email);
  if (!user) return;
  const userAgent = meta?.userAgent ?? null;
  const ip = meta?.ip ?? null;
  // Best-effort device label.
  let deviceLabel: string | null = null;
  if (userAgent) {
    if (/Chrome\/\d+/.test(userAgent) && /Mac OS X/.test(userAgent)) deviceLabel = 'Chrome on macOS';
    else if (/Firefox\/\d+/.test(userAgent) && /Mac OS X/.test(userAgent)) deviceLabel = 'Firefox on macOS';
    else if (/Chrome\/\d+/.test(userAgent) && /Windows/.test(userAgent)) deviceLabel = 'Chrome on Windows';
    else if (/Safari\/\d+/.test(userAgent) && /Mac OS X/.test(userAgent)) deviceLabel = 'Safari on macOS';
    else if (/Edg\/\d+/.test(userAgent) && /Windows/.test(userAgent)) deviceLabel = 'Edge on Windows';
  }
  const { id: sessionId } = await createSession({
    userId: user.id,
    ip,
    userAgent,
    deviceLabel,
  });
  session.sessionId = sessionId;
  await session.save();
  // `name` is accepted for API symmetry with dataSignUp; it's persisted on
  // the user row by the signup handler, not here.
  void name;
}

export async function clearLocalSession(): Promise<void> {
  const session = await getSession();
  if (session.sessionId) {
    // Find the user from the session to scope the revoke.
    // We don't have userId in cookie anymore, so fetch the row.
    const valid = await validateSession(session.sessionId);
    if (valid.ok) {
      await revokeSession(valid.session.id, valid.session.userId);
    }
  }
  session.destroy();
}

export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  if (!session.sessionId) return null;
  // Per-process cache — the same browser typically fires getCurrentUser
  // 2-3x per page (Header, layout banners, the page body). 30s TTL cuts
  // ~2 DB round-trips per duplicate call without making logout feel
  // laggy. See src/lib/auth-cache.ts for the eviction policy.
  const { getCachedForSession } = await import('@/lib/auth-cache');
  return getCachedForSession(session.sessionId, async () => {
    const valid = await validateSession(session.sessionId!);
    if (!valid.ok) return null;
    // Sliding refresh — fire-and-forget; failures don't break the request.
    // touchSession is throttled to 5 min so this is cheap.
    void import('@/lib/repos/session').then(
      ({ touchSession }) => touchSession(session.sessionId!),
    );
    return _findById(valid.session.userId);
  });
}

/**
 * Request-scoped memo of `getCurrentUser`. The belt-and-braces combo
 * `React.cache()` + the 30s `_getCachedForSession` cache means:
 *   - within one request, every `getCurrentUser()` call short-circuits
 *     to the first result (React dedup)
 *   - across requests, the 30s session-keyed cache prevents re-fetching
 *     the user row when the same session pings us again
 * `React.cache()` is the right tool here because the underlying call
 * chain (cookies -> iron-session -> validateSession -> findUserById) is
 * expensive on cold start and the layout alone fires it 3+ times.
 */
export const getCurrentUserCached = cache(getCurrentUser);

export async function requireUser(): Promise<User> {
  const u = await getCurrentUser();
  if (!u) throw new Error('Unauthorized');
  return u;
}

/**
 * List all active sessions for the current user (used by the
 * /settings/sessions page). Re-exported here for convenience.
 */
export { listActiveSessionsForUser };
export type { SessionRow };

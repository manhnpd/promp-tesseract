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
 * Read client IP and User-Agent from request headers (best-effort).
 * Used at session creation to populate the device label.
 */
function readClientMeta() {
  const c = cookies();
  // Note: cookies() is async in App Router context.
  // We can't await here synchronously; the caller (ensureLocalSession)
  // is async so we re-read inside.
  return { _note: 'see ensureLocalSession for the async version' };
}

export async function ensureLocalSession(email: string, name?: string): Promise<void> {
  const session = await getSession();
  const user = await _findByEmail(email);
  if (!user) return;
  // Read client meta for the new session.
  const c = await cookies();
  const ip = c.get('x-forwarded-for')?.value?.split(',')[0]?.trim() ?? null;
  const userAgent = c.get('user-agent')?.value ?? null;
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
  // Suppress unused-name warning.
  void name;
  void readClientMeta;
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
  const valid = await validateSession(session.sessionId);
  if (!valid.ok) return null;
  // Sliding refresh — fire-and-forget; failures don't break the request.
  // touchSession is throttled to 5 min so this is cheap.
  void import('@/lib/repos/session').then(({ touchSession }) => touchSession(session.sessionId!));
  return _findById(valid.session.userId);
}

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

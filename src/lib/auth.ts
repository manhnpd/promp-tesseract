import { getIronSession, type IronSession, type SessionOptions } from 'iron-session';
import { cookies } from 'next/headers';
import {
  findUserByEmail as _findByEmail,
  findUserById as _findById,
  hashPassword as _hash,
  verifyPassword as _verify,
} from '@/lib/auth-utils';

export interface SessionData {
  userId?: number;
  email?: string;
  name?: string;
}

const SESSION_PASSWORD =
  process.env.SESSION_PASSWORD ??
  'dev-only-change-me-in-production-please-32chars-min!!';

const sessionOptions: SessionOptions = {
  password: SESSION_PASSWORD,
  cookieName: 'po_session',
  cookieOptions: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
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

export async function ensureLocalSession(email: string, name?: string): Promise<void> {
  const session = await getSession();
  const user = await _findByEmail(email);
  if (!user) return;
  session.userId = user.id;
  session.email = user.email;
  session.name = user.name ?? name ?? undefined;
  await session.save();
}

export async function clearLocalSession(): Promise<void> {
  const session = await getSession();
  session.destroy();
}

export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  if (!session.userId) return null;
  return _findById(session.userId);
}

export async function requireUser(): Promise<User> {
  const u = await getCurrentUser();
  if (!u) throw new Error('Unauthorized');
  return u;
}

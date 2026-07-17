/**
 * User repository — STUB for v2.
 *
 * v2: user identity lives in Supabase's auth.users, not in our schema.
 * This file is kept as a stub for callers that still import it; the
 * real user lookups go through getUserBySession in @/lib/repos/auth
 * which reads auth.users.
 */
import { asRepoError } from '@/lib/drizzle/errors';

export async function getUserById(_id: string): Promise<null> {
  return null;
}

export async function getUserByEmail(_email: string): Promise<null> {
  return null;
}

export async function updateProfile(_id: string, _patch: { name?: string | null }): Promise<never> {
  throw asRepoError(new Error('user repo deprecated in v2 — use auth repo + Supabase'), 'forbidden');
}

export async function createUser(_input: { email: string; passwordHash: string; name?: string | null }): Promise<never> {
  throw asRepoError(new Error('user repo deprecated in v2 — Supabase Auth owns users'), 'forbidden');
}

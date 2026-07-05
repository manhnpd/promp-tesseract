/**
 * Admin access check. Configured via env: ADMIN_EMAILS (comma-separated list).
 *
 * Admins can:
 * - Access /admin/* routes
 * - List/view/delete all prompts (incl. private)
 * - List users
 * - View system stats
 */

import { dataGetUser, type UserMe } from '@/lib/data';

export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
}

export function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS ?? '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function isAdminUser(user: UserMe | null): Promise<boolean> {
  if (!user?.email) return false;
  return getAdminEmails().has(user.email.trim().toLowerCase());
}

export async function requireAdmin(): Promise<AdminUser> {
  const u = await dataGetUser();
  if (!u || !(await isAdminUser(u))) {
    throw new Error('forbidden');
  }
  return u;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
}

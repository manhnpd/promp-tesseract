/**
 * Password reset tokens. Stored in `password_resets` table.
 * Tokens are opaque random strings with a TTL (default 1h).
 */

import { db, queryAll, queryOne, queryRun } from '@/lib/db';
import crypto from 'node:crypto';
import { findUserByEmail, type UserRow } from '@/lib/auth-utils';
import { hashPassword } from '@/lib/auth-utils';

export const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface ResetRow {
  token: string;
  user_id: number;
  expires_at: number;
}

export async function ensureResetTable() {
  await db.ready();
  await db.queryRun(
    `CREATE TABLE IF NOT EXISTS password_resets (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
  );
  await db.queryRun(
    `CREATE INDEX IF NOT EXISTS idx_resets_user ON password_resets(user_id)`,
  );
}

export async function createResetToken(email: string): Promise<{
  ok: boolean;
  user: UserRow | null;
  token?: string;
}> {
  await ensureResetTable();
  const user = await findUserByEmail(email);
  if (!user) return { ok: false, user: null };

  // Invalidate any prior outstanding tokens for this user
  await queryRun('DELETE FROM password_resets WHERE user_id = ?', [user.id]);

  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + RESET_TTL_MS;
  await queryRun(
    'INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, ?)',
    [token, user.id, expiresAt],
  );

  return { ok: true, user, token };
}

export async function consumeResetToken(
  token: string,
): Promise<{ user: UserRow | null; error: string | null }> {
  await ensureResetTable();
  const row = await queryOne<ResetRow & { used_at: number | null }>(
    'SELECT token, user_id, expires_at, used_at FROM password_resets WHERE token = ?',
    [token],
  );
  if (!row) return { user: null, error: 'Liên kết không hợp lệ hoặc đã hết hạn.' };
  if (row.used_at) return { user: null, error: 'Liên kết đã được sử dụng.' };
  if (row.expires_at < Date.now()) {
    return { user: null, error: 'Liên kết đã hết hạn. Vui lòng yêu cầu link mới.' };
  }
  const user = await (
    await import('@/lib/auth-utils')
  ).findUserById(row.user_id);
  if (!user) return { user: null, error: 'Người dùng không tồn tại.' };
  return { user, error: null };
}

export async function commitPasswordReset(
  token: string,
  newPassword: string,
): Promise<{ ok: boolean; error: string | null }> {
  const { user, error } = await consumeResetToken(token);
  if (error || !user) return { ok: false, error: error ?? 'invalid' };

  const password_hash = await hashPassword(newPassword);
  await queryRun(
    'UPDATE users SET password_hash = ?, updated_at = datetime(\'now\') WHERE id = ?',
    [password_hash, user.id],
  );
  await queryRun('UPDATE password_resets SET used_at = ? WHERE token = ?', [
    Date.now(),
    token,
  ]);
  return { ok: true, error: null };
}

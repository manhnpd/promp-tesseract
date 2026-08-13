/**
 * Password reset tokens. Stored in `password_resets` table.
 * Tokens are opaque random strings with a TTL (default 1h).
 *
 * Phase A note: `password_resets` is a legacy table that isn't in
 * the Drizzle schema (it pre-dates the schema migration). The raw
 * SQL is preserved via Drizzle's `sql` template + `db.execute()`.
 * A future batch should add the table to `schema.sqlite.ts` and
 * generate a new migration.
 */

import { sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { users as usersTable } from '@/lib/drizzle/schema.sqlite';
import { findUserByEmail, findUserById, type UserRow } from '@/lib/auth-utils';
import { hashPassword } from '@/lib/auth-utils';

export const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface ResetRow {
  token: string;
  user_id: number;
  expires_at: number;
}

export async function ensureResetTable() {
  const dbClient = getSqliteClient();
  await dbClient.run(sql`
    CREATE TABLE IF NOT EXISTS password_resets (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  await dbClient.run(sql`CREATE INDEX IF NOT EXISTS idx_resets_user ON password_resets(user_id)`);
}

export async function createResetToken(email: string): Promise<{
  ok: boolean;
  user: UserRow | null;
  token?: string;
}> {
  await ensureResetTable();
  const user = await findUserByEmail(email);
  if (!user) return { ok: false, user: null };

  const dbClient = getSqliteClient();

  // Invalidate any prior outstanding tokens for this user
  await dbClient.run(sql`DELETE FROM password_resets WHERE user_id = ${user.id}`);

  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + RESET_TTL_MS;
  await dbClient.run(
    sql`INSERT INTO password_resets (token, user_id, expires_at) VALUES (${token}, ${user.id}, ${expiresAt})`,
  );

  return { ok: true, user, token };
}

export async function consumeResetToken(
  token: string,
): Promise<{ user: UserRow | null; error: string | null }> {
  await ensureResetTable();
  const dbClient = getSqliteClient();
  const rows = await dbClient.all<{
    token: string;
    user_id: number;
    expires_at: number;
    used_at: number | null;
  }>(sql`SELECT token, user_id, expires_at, used_at FROM password_resets WHERE token = ${token}`);
  const row = rows[0];
  if (!row) return { user: null, error: 'Liên kết không hợp lệ hoặc đã hết hạn.' };
  if (row.used_at) return { user: null, error: 'Liên kết đã được sử dụng.' };
  if (row.expires_at < Date.now()) {
    return { user: null, error: 'Liên kết đã hết hạn. Vui lòng yêu cầu link mới.' };
  }
  const user = await findUserById(row.user_id);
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
  const dbClient = getSqliteClient();
  await dbClient
    .update(usersTable)
    .set({ passwordHash: password_hash, updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` })
    .where(eq(usersTable.id, user.id));
  await dbClient.run(sql`UPDATE password_resets SET used_at = ${Date.now()} WHERE token = ${token}`);
  return { ok: true, error: null };
}

/**
 * API keys for the public API (Phase 4).
 * Format: `po_live_<random>`. Hashed before storage.
 */

import { db, queryAll, queryOne, queryRun } from '@/lib/db';
import crypto from 'node:crypto';

export interface ApiKey {
  id: number;
  user_id: number;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked: boolean;
}

export async function ensureApiKeysTable() {
  await db.ready();
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS api_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      key_hash TEXT NOT NULL,
      prefix TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      last_used_at INTEGER,
      revoked INTEGER DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  await db.queryRun(
    'CREATE INDEX IF NOT EXISTS idx_apikeys_user ON api_keys(user_id, created_at DESC)',
  );
}

function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function createApiKey(
  userId: number,
  name: string,
): Promise<{ id: number; key: string; prefix: string }> {
  await ensureApiKeysTable();
  const raw = `po_live_${crypto.randomBytes(24).toString('base64url')}`;
  const prefix = raw.slice(0, 10);
  const keyHash = hashKey(raw);
  const r = await queryRun(
    'INSERT INTO api_keys (user_id, name, key_hash, prefix) VALUES (?, ?, ?, ?)',
    [userId, name, keyHash, prefix],
  );
  return { id: Number(r.lastInsertRowid), key: raw, prefix };
}

export async function listApiKeys(userId: number): Promise<ApiKey[]> {
  await ensureApiKeysTable();
  const rows = (await queryAll(
    'SELECT id, user_id, name, prefix, created_at, last_used_at, revoked FROM api_keys WHERE user_id = ? ORDER BY created_at DESC',
    [userId],
  )) as Array<{
    id: number;
    user_id: number;
    name: string;
    prefix: string;
    created_at: string;
    last_used_at: number | null;
    revoked: number;
  }>;
  return rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    name: r.name,
    prefix: r.prefix,
    created_at: r.created_at,
    last_used_at: r.last_used_at ? new Date(r.last_used_at).toISOString() : null,
    revoked: !!r.revoked,
  }));
}

export async function revokeApiKey(userId: number, keyId: number): Promise<boolean> {
  await ensureApiKeysTable();
  const r = await queryRun(
    'UPDATE api_keys SET revoked = 1 WHERE user_id = ? AND id = ?',
    [userId, keyId],
  );
  return r.changes > 0;
}

export async function validateApiKey(raw: string): Promise<{ userId: number; keyId: number } | null> {
  if (!raw.startsWith('po_live_')) return null;
  await ensureApiKeysTable();
  const keyHash = hashKey(raw);
  const row = (await queryOne(
    'SELECT id, user_id FROM api_keys WHERE key_hash = ? AND revoked = 0',
    [keyHash],
  )) as { id: number; user_id: number } | undefined;
  if (!row) return null;
  // Bump last_used_at
  await queryRun('UPDATE api_keys SET last_used_at = ? WHERE id = ?', [Date.now(), row.id]);
  return { userId: row.user_id, keyId: row.id };
}

/**
 * API keys repository — Phase A (sub-task #1e.5).
 *
 * Drizzle port of the legacy `src/lib/api-keys.ts`. Public API
 * preserved 1:1. The format `po_live_<random>` and the SHA-256
 * hashing pattern stay in lock-step with the legacy implementation.
 */
import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { apiKeys } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

// ───────────────────────────────────────────────────────────────────────
//  Types — identical to legacy api-keys.ts
// ───────────────────────────────────────────────────────────────────────
export interface ApiKey {
  id: number;
  user_id: number;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked: boolean;
}

function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * ensureApiKeysTable was the legacy idempotent-CREATE bootstrap.
 * Drizzle migrations own the schema now; this is a no-op kept
 * for backward compat. Will be removed in 1f.
 *
 * @deprecated Drizzle migrations own the schema.
 */
export async function ensureApiKeysTable(): Promise<void> {
  // No-op. drizzle/migrations.sqlite/0000_*.sql creates the api_keys
  // table with the same shape (id, user_id, name, key_hash, prefix,
  // created_at, last_used_at, revoked) + idx_apikeys_user index.
}

/**
 * Create a new API key for a user. The plaintext key is returned
 * ONCE in the response — the stored `key_hash` is the SHA-256 of
 * the key, so the plaintext can never be recovered from the DB.
 */
export async function createApiKey(
  userId: number,
  name: string,
): Promise<{ id: number; key: string; prefix: string }> {
  const db = getSqliteClient();
  try {
    const raw = `po_live_${crypto.randomBytes(24).toString('base64url')}`;
    const prefix = raw.slice(0, 10);
    const keyHash = hashKey(raw);
    const inserted = await db
      .insert(apiKeys)
      .values({ userId, name, keyHash, prefix })
      .returning({ id: apiKeys.id });
    return { id: inserted[0].id, key: raw, prefix };
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listApiKeys(userId: number): Promise<ApiKey[]> {
  const db = getSqliteClient();
  try {
    const rows = await db
      .select({
        id: apiKeys.id,
        userId: apiKeys.userId,
        name: apiKeys.name,
        prefix: apiKeys.prefix,
        createdAt: apiKeys.createdAt,
        lastUsedAt: apiKeys.lastUsedAt,
        revoked: apiKeys.revoked,
      })
      .from(apiKeys)
      .where(eq(apiKeys.userId, userId))
      .orderBy(desc(apiKeys.createdAt));
    return rows.map((r) => ({
      id: r.id,
      user_id: r.userId,
      name: r.name,
      prefix: r.prefix,
      created_at: r.createdAt ?? '',
      last_used_at: r.lastUsedAt ? new Date(r.lastUsedAt).toISOString() : null,
      revoked: !!r.revoked,
    }));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function revokeApiKey(userId: number, keyId: number): Promise<boolean> {
  const db = getSqliteClient();
  try {
    const r = await db
      .update(apiKeys)
      .set({ revoked: true })
      .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, userId)))
      .returning({ id: apiKeys.id });
    return r.length > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Validate a presented API key. Returns the owning user + key row
 * on success, or null if the key is unknown or revoked. On success
 * bumps `last_used_at` to the current epoch milliseconds (matching
 * the legacy INTEGER column).
 */
export async function validateApiKey(
  raw: string,
): Promise<{ userId: number; keyId: number } | null> {
  if (!raw.startsWith('po_live_')) return null;
  const db = getSqliteClient();
  try {
    const keyHash = hashKey(raw);
    const rows = await db
      .select({ id: apiKeys.id, userId: apiKeys.userId })
      .from(apiKeys)
      .where(and(eq(apiKeys.keyHash, keyHash), eq(apiKeys.revoked, false)))
      .limit(1);
    if (rows.length === 0) return null;
    await db
      .update(apiKeys)
      .set({ lastUsedAt: Date.now() })
      .where(eq(apiKeys.id, rows[0].id));
    return { userId: rows[0].userId, keyId: rows[0].id };
  } catch (err) {
    throw asRepoError(err);
  }
}

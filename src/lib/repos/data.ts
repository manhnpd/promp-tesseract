/**
 * Auth + prompts data facade — Phase A (sub-task #1e.8).
 *
 * Drizzle port of the legacy `src/lib/data.ts` raw-SQL functions.
 * Public API preserved 1:1. The `dataSignUp` / `dataSignIn` wrappers
 * still dynamic-import `@/lib/auth-utils` for password hashing +
 * user creation — that file's user-table queries stay on raw SQL for
 * 1e.8 (they overlap with the auth surface; will be unified in a
 * follow-up).
 *
 * Risk note: this is the second auth critical path after 1e.7.
 * Every page in the app calls `dataGetUser()` to read the session
 * user. The function delegates to `@/lib/auth getCurrentUser()`
 * (unchanged), so the actual session lookup is unaffected by this
 * commit.
 */
import { and, desc, eq, sql } from 'drizzle-orm';
import { getSqliteClient, getDialect } from '@/lib/drizzle';
import { users, prompts } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

// ───────────────────────────────────────────────────────────────────────
//  Re-exports kept for backward compat
// ───────────────────────────────────────────────────────────────────────
export const isSupabaseConfigured = () => false;
export { getDialect as dbBackend };

// ───────────────────────────────────────────────────────────────────────
//  Types — identical to legacy data.ts
// ───────────────────────────────────────────────────────────────────────
export type PromptRow = {
  id: number;
  slug: string;
  original: string;
  enhanced: string;
  changes: { what: string; why: string }[];
  quality: Record<string, number>;
  model: string;
  framework: string;
  language: string;
  persona: string | null;
  granularity: string | null;
  output_format: string | null;
  is_public: boolean;
  view_count: number;
  created_at: string;
  user_id: number;
};

export type UserMe = { id: string; email: string; name: string | null } | null;

export interface AdminUserSummary {
  id: number;
  email: string;
  name: string | null;
  role: 'user' | 'admin';
  tokens_used: number;
  tokens_quota: number;
  tokens_reset_at: string;
  created_at: string;
}

/* ====================================================================== */
/*  AUTH — thin wrappers around @/lib/auth-utils (hash + verify)          */
/* ====================================================================== */

export async function dataSignUp(args: {
  email: string;
  password: string;
  name?: string;
}): Promise<{ user: UserMe; error: string | null }> {
  try {
    const normalized = args.email.trim().toLowerCase();
    const db = getSqliteClient();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalized))
      .limit(1);
    if (existing.length > 0) return { user: null, error: 'Email đã được sử dụng.' };

    // bcryptjs only — dynamic-import so this file stays out of client bundles
    const { hashPassword, createUser } = await import('@/lib/auth-utils');
    const password_hash = await hashPassword(args.password);
    const created = await createUser(normalized, password_hash, args.name);

    return {
      user: { id: String(created.id), email: created.email, name: created.name },
      error: null,
    };
  } catch (err) {
    return { user: null, error: err instanceof Error ? err.message : 'unknown' };
  }
}

export async function dataSignIn(args: {
  email: string;
  password: string;
}): Promise<{ user: UserMe; error: string | null }> {
  try {
    const { findUserByEmail, verifyPassword } = await import('@/lib/auth-utils');
    const user = await findUserByEmail(args.email);
    if (!user) return { user: null, error: 'Email hoặc mật khẩu không đúng.' };

    const db = getSqliteClient();
    const row = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);
    if (row.length === 0) return { user: null, error: 'Email hoặc mật khẩu không đúng.' };
    const valid = await verifyPassword(args.password, row[0].passwordHash);
    if (!valid) return { user: null, error: 'Email hoặc mật khẩu không đúng.' };

    return {
      user: { id: String(user.id), email: user.email, name: user.name },
      error: null,
    };
  } catch (err) {
    return { user: null, error: err instanceof Error ? err.message : 'unknown' };
  }
}

export async function dataSignOut(): Promise<void> {
  // Session managed by iron-session — no DB action needed.
}

export async function dataGetUser(): Promise<UserMe> {
  // The session lookup is in @/lib/auth (unchanged). dataGetUser
  // delegates so the actual session read isn't affected by this port.
  try {
    const { getCurrentUser } = await import('@/lib/auth');
    const u = await getCurrentUser();
    if (!u) return null;
    return { id: String(u.id), email: u.email, name: u.name };
  } catch (err) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[dataGetUser] swallowed error:', err);
    }
    return null;
  }
}

/* ====================================================================== */
/*  ADMIN                                                                 */
/* ====================================================================== */

export async function dataListAllUsers(): Promise<AdminUserSummary[]> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        tokensUsed: users.tokensUsed,
        tokensQuota: users.tokensQuota,
        tokensResetAt: users.tokensResetAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(users.id);
    return rows.map((r) => ({
      id: r.id,
      email: r.email ?? '',
      name: r.name,
      role: r.role === 'admin' ? 'admin' : 'user',
      tokens_used: r.tokensUsed,
      tokens_quota: r.tokensQuota,
      tokens_reset_at: r.tokensResetAt ?? '',
      created_at: r.createdAt ?? '',
    }));
  } catch (err) {
    throw asRepoError(err);
  }
}

/* ====================================================================== */
/*  PROMPTS                                                               */
/* ====================================================================== */

export async function dataSavePrompt(args: {
  userId: string;
  original: string;
  enhanced: string;
  changes: { what: string; why: string }[];
  quality: Record<string, number>;
  model: string;
  framework: string;
  language: string;
  persona?: string;
  granularity?: string;
  outputFormat?: string;
  isPublic?: boolean;
}): Promise<{ id: number; slug: string }> {
  const userId = Number(args.userId);
  if (!Number.isFinite(userId)) throw new Error('Invalid user id');

  const slugBase =
    args.enhanced
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'prompt';
  let slug = slugBase;
  let n = 0;
  try {
    const db = getSqliteClient();
    // Ensure unique slug — loop with a hard cap.
    while (true) {
      const dup = await db
        .select({ id: prompts.id })
        .from(prompts)
        .where(eq(prompts.slug, slug))
        .limit(1);
      if (dup.length === 0) break;
      n += 1;
      slug = `${slugBase}-${n}`;
      if (n > 100) {
        slug = `${slugBase}-${Date.now()}`;
        break;
      }
    }
    const inserted = await db
      .insert(prompts)
      .values({
        userId,
        slug,
        original: args.original,
        enhanced: args.enhanced,
        changes: JSON.stringify(args.changes),
        quality: JSON.stringify(args.quality),
        model: args.model,
        framework: args.framework,
        language: args.language,
        persona: args.persona ?? null,
        granularity: args.granularity ?? null,
        outputFormat: args.outputFormat ?? null,
        isPublic: args.isPublic ?? false,
      })
      .returning({ id: prompts.id });
    return { id: inserted[0].id, slug };
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataListMyPrompts(
  userId: string,
  limit = 100,
): Promise<PromptRow[]> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select()
      .from(prompts)
      .where(eq(prompts.userId, Number(userId)))
      .orderBy(desc(prompts.createdAt))
      .limit(limit);
    return rows.map(toPromptRow);
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataListPublicPrompts(limit = 60): Promise<PromptRow[]> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select()
      .from(prompts)
      .where(eq(prompts.isPublic, true))
      .orderBy(desc(prompts.viewCount), desc(prompts.createdAt))
      .limit(limit);
    return rows.map(toPromptRow);
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataGetPrompt(
  id: number | string,
  isOwner: boolean,
): Promise<PromptRow | null> {
  const numeric = Number(id);
  if (!Number.isFinite(numeric)) return null;
  try {
    const db = getSqliteClient();
    const rows = await db
      .select()
      .from(prompts)
      .where(eq(prompts.id, numeric))
      .limit(1);
    if (rows.length === 0) return null;
    const p = toPromptRow(rows[0]);
    if (!p.is_public && !isOwner) return null;
    // Best-effort view_count bump — don't fail the read on error.
    db.update(prompts)
      .set({ viewCount: sql`${prompts.viewCount} + 1` })
      .where(eq(prompts.id, numeric))
      .catch(() => undefined);
    return p;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataUpdatePrompt(
  id: number | string,
  userId: string,
  action: 'publish' | 'unpublish' | 'delete',
): Promise<{ ok: boolean; isPublic?: boolean; deleted?: boolean }> {
  const numeric = Number(id);
  if (!Number.isFinite(numeric)) return { ok: false };
  try {
    const db = getSqliteClient();
    const userIdN = Number(userId);
    const owner = await db
      .select({ userId: prompts.userId })
      .from(prompts)
      .where(eq(prompts.id, numeric))
      .limit(1);
    if (owner.length === 0 || owner[0].userId !== userIdN) return { ok: false };

    if (action === 'publish') {
      await db.update(prompts).set({ isPublic: true }).where(eq(prompts.id, numeric));
      return { ok: true, isPublic: true };
    }
    if (action === 'unpublish') {
      await db.update(prompts).set({ isPublic: false }).where(eq(prompts.id, numeric));
      return { ok: true, isPublic: false };
    }
    await db.delete(prompts).where(eq(prompts.id, numeric));
    return { ok: true, deleted: true };
  } catch (err) {
    throw asRepoError(err);
  }
}

/* ====================================================================== */
/*  Row mappers — Drizzle camelCase → public snake_case                   */
/* ====================================================================== */

function toPromptRow(row: typeof prompts.$inferSelect): PromptRow {
  return {
    id: row.id,
    slug: row.slug,
    original: row.original,
    enhanced: row.enhanced,
    changes: parseJson(row.changes, [] as { what: string; why: string }[]),
    quality: parseJson(row.quality, {} as Record<string, number>),
    model: row.model,
    framework: row.framework,
    language: row.language,
    persona: row.persona,
    granularity: row.granularity,
    output_format: row.outputFormat,
    is_public: row.isPublic,
    view_count: row.viewCount,
    created_at: row.createdAt ?? '',
    user_id: row.userId,
  };
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  if (value && typeof value === 'object') return value as T;
  return fallback;
}

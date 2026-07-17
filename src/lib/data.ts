/**
 * Unified data layer — uses Turso (libSQL) if configured, else local SQLite file.
 * Same calling convention either way.
 *
 * bcryptjs is no longer statically imported here (it was only used by
 * `dataSignUp` and `dataSignIn`, which are now `await import`-ed). The
 * build was failing because static `import { hashPassword }` from
 * `auth-utils` was pulling bcryptjs into a client chunk that Turbopack was
 * building for `error.tsx` and the layout.
 *
 * Canonical SQLite path for prompt CRUD (dataSavePrompt / dataListMyPrompts
 * / dataGetPrompt / dataUpdatePrompt). A parallel Postgres-only
 * implementation exists in src/lib/repos/prompt.ts; with the default
 * SQLite dialect, that path throws at runtime. New callers should use
 * the functions in this file. See Critical #10 in the audit for the
 * full context and the planned consolidation.
 */

import { dbBackend, db, queryAll, queryOne, queryRun } from '@/lib/db';

export const isSupabaseConfigured = () => false; // legacy name kept for compatibility
export { dbBackend };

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

/* ===================================================================== */
/*  AUTH                                                                  */
/* ===================================================================== */

export async function dataSignUp(args: {
  email: string;
  password: string;
  name?: string;
}): Promise<{ user: UserMe; error: string | null }> {
  await db.ready();
  try {
    const normalized = args.email.trim().toLowerCase();
    const existing = await queryOne<{ id: number }>(
      'SELECT id FROM users WHERE email = ?',
      [normalized],
    );
    if (existing) return { user: null, error: 'Email đã được sử dụng.' };

    // bcryptjs only — dynamic-import so this file stays out of client bundles
    const { hashPassword, createUser } = await import('@/lib/auth-utils');
    const password_hash = await hashPassword(args.password);
    const created = await createUser(normalized, password_hash, args.name);

    return {
      user: {
        id: String(created.id),
        email: created.email,
        name: created.name,
      },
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
  await db.ready();
  try {
    const { findUserByEmail, verifyPassword } = await import('@/lib/auth-utils');
    const user = await findUserByEmail(args.email);
    if (!user) return { user: null, error: 'Email hoặc mật khẩu không đúng.' };

    const row = await queryOne<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = ?',
      [user.id],
    );
    if (!row) return { user: null, error: 'Email hoặc mật khẩu không đúng.' };
    const valid = await verifyPassword(args.password, row.password_hash);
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
  // Restore the v1 path that talks to libSQL via auth.ts. The M2-M5
  // attempt to route this through getUserBySession assumed DATABASE_DIALECT=pg
  // and a Supabase-auth UUID session, neither of which is true on the
  // current production. Reverted in this commit; a future commit will
  // route this through the new repo once the data layer is actually
  // on Postgres.
  try {
    const { getCurrentUser } = await import('@/lib/auth');
    const u = await getCurrentUser();
    if (!u) return null;
    return { id: String(u.id), email: u.email, name: u.name };
  } catch (err) {
    // High #4: at least log in dev so silent logouts are visible.
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[dataGetUser] swallowed error:', err);
    }
    return null;
  }
}

/* ===================================================================== */
/*  ADMIN                                                                 */
/* ===================================================================== */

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

export async function dataListAllUsers(): Promise<AdminUserSummary[]> {
  await db.ready();
  const rows = await queryAll<AdminUserSummary>(
    `SELECT id, email, name, role, tokens_used, tokens_quota, tokens_reset_at, created_at
       FROM users
      ORDER BY id`,
  );
  return rows.map((r) => ({
    id: Number(r.id ?? 0),
    email: String(r.email ?? ''),
    name: r.name == null ? null : String(r.name),
    role: r.role === 'admin' ? 'admin' : 'user',
    tokens_used: Number(r.tokens_used ?? 0),
    tokens_quota: Number(r.tokens_quota ?? 0),
    tokens_reset_at: String(r.tokens_reset_at ?? ''),
    created_at: String(r.created_at ?? ''),
  }));
}

/* ===================================================================== */
/*  PROMPTS                                                               */
/* ===================================================================== */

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
  await db.ready();
  const userId = Number(args.userId);
  if (!Number.isFinite(userId)) throw new Error('Invalid user id');

  const slugBase = args.enhanced
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'prompt';
  let slug = slugBase;
  let n = 0;
  // Ensure unique slug
  while (await queryOne('SELECT 1 FROM prompts WHERE slug = ?', [slug])) {
    n += 1;
    slug = `${slugBase}-${n}`;
    if (n > 100) {
      slug = `${slugBase}-${Date.now()}`;
      break;
    }
  }

  const r = await queryRun(
    `INSERT INTO prompts
     (user_id, slug, original, enhanced, changes, quality, model, framework, language, persona, granularity, output_format, is_public)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      userId,
      slug,
      args.original,
      args.enhanced,
      JSON.stringify(args.changes),
      JSON.stringify(args.quality),
      args.model,
      args.framework,
      args.language,
      args.persona ?? null,
      args.granularity ?? null,
      args.outputFormat ?? null,
      args.isPublic ? 1 : 0,
    ],
  );

  return { id: Number(r.lastInsertRowid), slug };
}

export async function dataListMyPrompts(
  userId: string,
  limit = 100,
): Promise<PromptRow[]> {
  await db.ready();
  const rows = await queryAll<PromptRow>(
    'SELECT * FROM prompts WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
    [Number(userId), limit],
  );
  return rows.map(toPromptRow);
}

export async function dataListPublicPrompts(limit = 60): Promise<PromptRow[]> {
  await db.ready();
  const rows = await queryAll<PromptRow>(
    'SELECT * FROM prompts WHERE is_public = 1 ORDER BY view_count DESC, created_at DESC LIMIT ?',
    [limit],
  );
  return rows.map(toPromptRow);
}

export async function dataGetPrompt(
  id: number | string,
  isOwner: boolean,
): Promise<PromptRow | null> {
  await db.ready();
  const numeric = Number(id);
  if (!Number.isFinite(numeric)) return null;
  const row = await queryOne<PromptRow>('SELECT * FROM prompts WHERE id = ?', [numeric]);
  if (!row) return null;
  const p = toPromptRow(row);
  if (!p.is_public && !isOwner) return null;
  // Best-effort bump (don't fail on error)
  queryRun('UPDATE prompts SET view_count = view_count + 1 WHERE id = ?', [numeric]).catch(
    () => undefined,
  );
  return p;
}

export async function dataUpdatePrompt(
  id: number | string,
  userId: string,
  action: 'publish' | 'unpublish' | 'delete',
): Promise<{ ok: boolean; isPublic?: boolean; deleted?: boolean }> {
  await db.ready();
  const numeric = Number(id);
  if (!Number.isFinite(numeric)) return { ok: false };
  const userIdN = Number(userId);
  const row = await queryOne<{ user_id: number }>(
    'SELECT user_id FROM prompts WHERE id = ?',
    [numeric],
  );
  if (!row || row.user_id !== userIdN) return { ok: false };

  if (action === 'publish') {
    await queryRun('UPDATE prompts SET is_public = 1 WHERE id = ?', [numeric]);
    return { ok: true, isPublic: true };
  }
  if (action === 'unpublish') {
    await queryRun('UPDATE prompts SET is_public = 0 WHERE id = ?', [numeric]);
    return { ok: true, isPublic: false };
  }
  await queryRun('DELETE FROM prompts WHERE id = ?', [numeric]);
  return { ok: true, deleted: true };
}

function toPromptRow(row: QueryRowLike): PromptRow {
  return {
    id: Number(row.id ?? 0),
    slug: String(row.slug ?? ''),
    original: String(row.original ?? ''),
    enhanced: String(row.enhanced ?? ''),
    changes: parseJson(row.changes, [] as { what: string; why: string }[]),
    quality: parseJson(row.quality, {} as Record<string, number>),
    model: String(row.model ?? ''),
    framework: String(row.framework ?? ''),
    language: String(row.language ?? ''),
    persona: row.persona == null ? null : String(row.persona),
    granularity: row.granularity == null ? null : String(row.granularity),
    output_format:
      row.output_format == null ? null : String(row.output_format),
    is_public: Boolean(row.is_public ?? row.isPublic),
    view_count: Number(row.view_count ?? 0),
    created_at: String(row.created_at ?? ''),
    user_id: Number(row.user_id ?? 0),
  };
}

type QueryRowLike = Record<string, unknown>;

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

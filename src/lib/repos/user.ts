/**
 * User repository — typed wrappers around the users table.
 *
 * Spec §7.1 / §7.2:
 *  - Returns Promise<T> with T = InferSelectModel (no `any`).
 *  - Repo trusts its input (Zod validation at the edge).
 *  - Never throw raw DB errors; map to RepoError.
 *
 * NOTE: schema.pg.ts is the canonical source. schema.sqlite.ts is still
 * a P1.3 placeholder, so this repo only works with DATABASE_DIALECT=pg
 * until schema parity (P2.1) is fully resolved.
 */
import { eq, sql } from 'drizzle-orm';
import type { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/db/client.pg';
import { users } from '@/lib/db/schema.pg';
import { RepoError, asRepoError } from '@/lib/db/errors';

type User = InferSelectModel<typeof users>;
type NewUser = InferInsertModel<typeof users>;

export async function getUserById(id: bigint): Promise<User | null> {
  try {
    const db = getPgClient();
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getUserByEmail(email: string): Promise<User | null> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function updateProfile(
  id: bigint,
  patch: Partial<Pick<User, 'name'>>,
): Promise<User> {
  try {
    const db = getPgClient();
    const [updated] = await db
      .update(users)
      .set({ ...patch, updatedAt: sql`now()` })
      .where(eq(users.id, id))
      .returning();
    if (!updated) throw new RepoError('user_not_found');
    return updated;
  } catch (err) {
    throw asRepoError(err, 'user_not_found');
  }
}

export async function createUser(input: NewUser): Promise<User> {
  try {
    const db = getPgClient();
    const [created] = await db.insert(users).values(input).returning();
    if (!created) throw new RepoError('unknown', 'insert returned no row');
    return created;
  } catch (err) {
    throw asRepoError(err, 'email_taken');
  }
}

/**
 * Lightweight password hashing + SQLite user queries (using libsql now).
 */

import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { users as usersTable } from '@/lib/drizzle/schema.sqlite';

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export interface UserRow {
  id: number;
  email: string;
  name: string | null;
  created_at: string;
}

export const findUserByEmail = async (email: string): Promise<UserRow | null> => {
  const dbClient = getSqliteClient();
  const rows = await dbClient
    .select({ id: usersTable.id, email: usersTable.email, name: usersTable.name, createdAt: usersTable.createdAt })
    .from(usersTable)
    .where(eq(usersTable.email, email.trim().toLowerCase()))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    email: r.email,
    name: r.name,
    created_at: r.createdAt ?? new Date().toISOString(),
  };
};

export const findUserById = async (id: number): Promise<UserRow | null> => {
  const dbClient = getSqliteClient();
  const rows = await dbClient
    .select({ id: usersTable.id, email: usersTable.email, name: usersTable.name, createdAt: usersTable.createdAt })
    .from(usersTable)
    .where(eq(usersTable.id, id))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    email: r.email,
    name: r.name,
    created_at: r.createdAt ?? new Date().toISOString(),
  };
};

export const createUser = async (
  email: string,
  password_hash: string,
  name?: string,
): Promise<UserRow> => {
  const dbClient = getSqliteClient();
  const inserted = await dbClient
    .insert(usersTable)
    .values({
      email: email.trim().toLowerCase(),
      name: name?.trim() || null,
      passwordHash: password_hash,
    })
    .returning({ id: usersTable.id });
  const id = inserted[0]?.id;
  if (id === undefined) {
    throw new Error('createUser: insert returned no id');
  }
  return {
    id,
    email,
    name: name?.trim() || null,
    created_at: new Date().toISOString(),
  };
};

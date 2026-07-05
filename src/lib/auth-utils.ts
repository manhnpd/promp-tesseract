/**
 * Lightweight password hashing + SQLite user queries (using libsql now).
 */

import bcrypt from 'bcryptjs';
import { db, queryOne } from '@/lib/db';

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export interface UserRow {
  id: number;
  email: string;
  name: string | null;
  created_at: string;
}

export const findUserByEmail = async (email: string): Promise<UserRow | null> => {
  return await queryOne<UserRow>(
    'SELECT id, email, name, created_at FROM users WHERE email = ?',
    [email.trim().toLowerCase()],
  );
};

export const findUserById = async (id: number): Promise<UserRow | null> => {
  return await queryOne<UserRow>(
    'SELECT id, email, name, created_at FROM users WHERE id = ?',
    [id],
  );
};

export const createUser = async (
  email: string,
  password_hash: string,
  name?: string,
): Promise<UserRow> => {
  await db.ready();
  const r = await db.queryRun(
    'INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)',
    [email.trim().toLowerCase(), name?.trim() || null, password_hash],
  );
  return {
    id: Number(r.lastInsertRowid),
    email,
    name: name?.trim() || null,
    created_at: new Date().toISOString(),
  };
};

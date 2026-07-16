/**
 * Tests for the auth repo.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postgres from 'postgres';
import { getUserBySession } from './auth';
import { createUser } from './user';
import { RepoError } from '@/lib/db/errors';

const TEST_DB = 'promp_tesseract_auth_repo_test';
const PG_URL_BASE = process.env.POSTGRES_URL ?? 'postgres://postgres:test@localhost:5432';
const TEST_URL = `${PG_URL_BASE}/${TEST_DB}`;

async function ensureDockerUp() {
  try {
    execSync('docker compose ps --status running postgres', { stdio: 'ignore' });
  } catch {
    execSync('docker compose up -d postgres', { stdio: 'inherit' });
  }
}

async function waitForReady(url: string, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const sq = postgres(url, { max: 1, idle_timeout: 1 });
      await sq`select 1`;
      await sq.end();
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error('postgres not ready');
}

beforeAll(async () => {
  await ensureDockerUp();
  await waitForReady(PG_URL_BASE);
  const admin = postgres(PG_URL_BASE, { max: 1 });
  await admin.unsafe(`DROP DATABASE IF EXISTS ${TEST_DB}`);
  await admin.unsafe(`CREATE DATABASE ${TEST_DB}`);
  await admin.end();
  await waitForReady(TEST_URL);

  const sq = postgres(TEST_URL, { max: 1 });
  const sql = readFileSync(
    resolve(__dirname, '../../../drizzle/migrations.pg/0000_init.sql'),
    'utf-8',
  );
  await sq.unsafe(sql.replace(/\/\*|\*\//g, ''));
  await sq.end();

  process.env.POSTGRES_URL = TEST_URL;
}, 60_000);

afterAll(async () => {
  const admin = postgres(PG_URL_BASE, { max: 1 });
  try {
    await admin.unsafe(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TEST_DB}' AND pid <> pg_backend_pid()`,
    );
  } catch {
    // ignore
  }
  try { await admin.unsafe(`DROP DATABASE IF EXISTS ${TEST_DB}`); } finally { await admin.end(); }
});

describe('auth repo', () => {
  it('getUserBySession returns the user when session is valid', async () => {
    const user = await createUser({
      email: 'session@example.com',
      passwordHash: 'x',
    });
    const fetched = await getUserBySession(user.id);
    expect(fetched.email).toBe('session@example.com');
  });

  it('getUserBySession throws session_invalid when no such user', async () => {
    let err: unknown = null;
    try {
      await getUserBySession(BigInt(999_999_999));
    } catch (e) { err = e; }
    expect(err).toBeInstanceOf(RepoError);
    expect((err as RepoError).code).toBe('session_invalid');
  });
});

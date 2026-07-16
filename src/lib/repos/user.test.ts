/**
 * Tests for the user repo.
 *
 * Uses a real Postgres instance (docker compose). Spins up a fresh
 * test database per run, applies the initial migration, then exercises
 * each function. No mocking of DB.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postgres from 'postgres';
import { getUserById, getUserByEmail, updateProfile, createUser } from './user';
import { RepoError } from '@/lib/db/errors';

const TEST_DB = 'promp_tesseract_user_repo_test';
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

let cleanup: (() => Promise<void>) | null = null;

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
  cleanup = async () => {
    const admin2 = postgres(PG_URL_BASE, { max: 1 });
    try { await admin2.unsafe(`DROP DATABASE IF EXISTS ${TEST_DB}`); } finally { await admin2.end(); }
  };
}, 60_000);

afterAll(async () => {
  // Terminate any lingering connections to the test DB (the cached
  // postgres client in client.pg.ts may still be open), then drop it.
  const admin = postgres(PG_URL_BASE, { max: 1 });
  try {
    await admin.unsafe(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${TEST_DB}' AND pid <> pg_backend_pid()`,
    );
  } catch {
    // ignore — db may not exist yet
  }
  await admin.end();
  if (cleanup) await cleanup();
});

describe('user repo', () => {
  it('getUserByEmail returns null when not found', async () => {
    expect(await getUserByEmail('nobody@example.com')).toBeNull();
  });

  it('createUser + getUserByEmail roundtrip', async () => {
    const created = await createUser({
      email: 'alice@example.com',
      passwordHash: 'x',
      name: 'Alice',
    });
    expect(created.email).toBe('alice@example.com');
    const fetched = await getUserByEmail('alice@example.com');
    expect(fetched?.id).toBe(created.id);
  });

  it('getUserById returns the user', async () => {
    const created = await createUser({
      email: 'bob@example.com',
      passwordHash: 'x',
    });
    const fetched = await getUserById(created.id);
    expect(fetched?.email).toBe('bob@example.com');
  });

  it('updateProfile changes the name', async () => {
    const created = await createUser({
      email: 'carol@example.com',
      passwordHash: 'x',
      name: 'Carol',
    });
    const updated = await updateProfile(created.id, { name: 'Carol 2' });
    expect(updated.name).toBe('Carol 2');
  });

  it('updateProfile throws user_not_found on missing id', async () => {
    await expect(updateProfile(BigInt(999_999_999), { name: 'X' })).rejects.toBeInstanceOf(RepoError);
  });

  it('createUser throws email_taken on duplicate', async () => {
    await createUser({ email: 'dup@example.com', passwordHash: 'x' });
    await expect(
      createUser({ email: 'dup@example.com', passwordHash: 'x' }),
    ).rejects.toBeInstanceOf(RepoError);
  });
});

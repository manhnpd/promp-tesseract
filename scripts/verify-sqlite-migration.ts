/* eslint-disable no-console */
/**
 * One-off verification script for the generated SQLite migration.
 * Applies drizzle/migrations.sqlite/0002_*.sql to a fresh file, then
 * smoke-tests the schema. Not part of the test suite — it requires
 * filesystem write access and uses a separate ./data path. To run:
 *
 *   npx tsx scripts/verify-sqlite-migration.ts
 *
 * Returns 0 on success, 1 on failure. Cleans up its own artifacts.
 */
import { createClient } from '@libsql/client';
import { readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';

const DB_PATH = './data/_migration_verify.db';
const MIGRATIONS_DIR = './drizzle/migrations.sqlite';

// Find the only .sql in the dir (drizzle-kit generate produces a single
// file per run; after the clean-slate reset there should be exactly one).
const sqlFiles = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql'));
if (sqlFiles.length === 0) {
  console.error(`No .sql files found in ${MIGRATIONS_DIR}. Run \`npm run db:gen\` first.`);
  process.exit(1);
}
if (sqlFiles.length > 1) {
  console.error(
    `Expected exactly one .sql in ${MIGRATIONS_DIR} (clean-slate), found ${sqlFiles.length}: ${sqlFiles.join(', ')}. ` +
      'Delete stale migrations or run from a clean slate.',
  );
  process.exit(1);
}
const MIGRATION = resolve(MIGRATIONS_DIR, sqlFiles[0]);
console.log(`Verifying ${MIGRATION}...`);

async function main() {
  // Clean slate.
  try { unlinkSync(DB_PATH); } catch { /* didn't exist */ }

  const client = createClient({ url: `file:${DB_PATH}` });
  const sql = readFileSync(MIGRATION, 'utf-8');

  // Drizzle uses '--> statement-breakpoint' to separate statements.
  const statements = sql.split('--> statement-breakpoint').map(s => s.trim()).filter(Boolean);
  console.log(`Applying ${statements.length} statements to fresh SQLite...`);

  for (const stmt of statements) {
    await client.execute(stmt);
  }
  console.log('OK: migration applied');

  // Smoke tests
  await client.execute({
    sql: `INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)`,
    args: ['test@x.com', 'Test', 'hash'],
  });
  const user = await client.execute({ sql: 'SELECT id, email FROM users WHERE email = ?', args: ['test@x.com'] });
  const userId = Number(user.rows[0].id);
  console.log(`OK: user insert + select (id=${userId})`);

  await client.execute({
    sql: `INSERT INTO prompts (user_id, slug, original, enhanced, changes, quality, model, framework, language) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [userId, 'test-slug-1', 'orig', 'enh', '[]', '{}', 'gemini-flash', 'auto', 'vi'],
  });
  const prompt = await client.execute({ sql: 'SELECT id, slug FROM prompts WHERE slug = ?', args: ['test-slug-1'] });
  console.log(`OK: prompt insert (slug=${prompt.rows[0].slug})`);

  // processed_events is the new table the cron needs
  await client.execute({
    sql: `INSERT INTO processed_events (event_id, type, gateway) VALUES (?, ?, ?)`,
    args: ['evt_1', 'payos.succeeded', 'payos'],
  });
  const evt = await client.execute({ sql: 'SELECT * FROM processed_events' });
  console.log(`OK: processed_events insert (rows=${evt.rows.length})`);

  // CHECK constraint on marketplace_sales.payment_method (the only one
  // that exists in the legacy schema — role on `users` is intentionally
  // unconstrained at the DB level; the Drizzle enum is TS-only).
  try {
    await client.execute({
      sql: `INSERT INTO marketplace_listings (seller_id, title, description, prompt_body, status) VALUES (?, ?, ?, ?, ?)`,
      args: [userId, 'Bad', 'x', 'y', 'superbanana'],
    });
    console.error('FAIL: CHECK constraint did not reject status=superbanana');
    process.exit(1);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes('CHECK constraint failed') || msg.includes('constraint')) {
      console.log('OK: CHECK constraint rejected invalid status on marketplace_listings');
    } else {
      console.error('UNEXPECTED:', msg);
      process.exit(1);
    }
  }

  // FK constraint
  try {
    await client.execute({
      sql: `INSERT INTO prompts (user_id, slug, original, enhanced, changes, quality, model, framework, language) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [99999, 'orphan', 'o', 'e', '[]', '{}', 'gemini-flash', 'auto', 'vi'],
    });
    console.error('FAIL: FK constraint did not reject orphan user_id');
    process.exit(1);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes('FOREIGN KEY') || msg.includes('constraint')) {
      console.log('OK: FK constraint rejected orphan user_id');
    } else {
      console.error('UNEXPECTED:', msg);
      process.exit(1);
    }
  }

  client.close();
  unlinkSync(DB_PATH);
  console.log('\n=== All checks passed ===');
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});

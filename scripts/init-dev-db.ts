// One-off: initialize the local SQLite schema
import { getSqliteClient } from '../src/lib/drizzle';

async function main() {
  // Touch the client so it opens the file (this runs the
  // ensureSchema bootstrap path that Drizzle migrations own).
  const client = getSqliteClient();
  await client.run('SELECT 1');
  console.log('OK: sqlite schema applied');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

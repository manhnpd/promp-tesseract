// One-off: apply current ensureSchema to a local sqlite file
import { db } from '../src/lib/db';

async function main() {
  await db.ready();
  console.log('OK: sqlite schema applied');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

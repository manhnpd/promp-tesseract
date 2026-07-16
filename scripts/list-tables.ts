import { createClient } from '@libsql/client';

async function main() {
  const c = createClient({ url: 'file:./data/app.db' });
  const r = await c.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  console.log('sqlite tables:');
  for (const row of r.rows) console.log('  ' + (row as any).name);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });

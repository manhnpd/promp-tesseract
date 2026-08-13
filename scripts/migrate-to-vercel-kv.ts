#!/usr/bin/env tsx
/**
 * Migrate Upstash cache + rate-limit state to Vercel KV.
 *
 * The plan calls for swapping the active KV backend at a future cutoff
 * when monthly volume crosses ~1M requests. To keep that switchover to a
 * feature-flag flip (`KV_BACKEND=vercel`), we need a one-shot migration of
 * existing keys from Upstash to Vercel KV without downtime.
 *
 * What this script does:
 *   1. Reads every key from Upstash using SCAN (non-blocking; cursor-based).
 *   2. For each key, fetches the value + TTL.
 *   3. Writes the value to Vercel KV with the original TTL preserved.
 *   4. Skips keys that already exist on Vercel KV (idempotent — re-running
 *      the script is safe and won't overwrite fresher values).
 *   5. Logs the count of migrated + skipped keys.
 *
 * Usage:
 *   # .env or env vars must have both sets of credentials
 *   UPSTASH_REDIS_REST_URL=...
 *   UPSTASH_REDIS_REST_TOKEN=...
 *   KV_REST_API_URL=...
 *   KV_REST_API_TOKEN=...
 *
 *   npx tsx scripts/migrate-to-vercel-kv.ts [--dry-run] [--key-prefix=ratelimit:] [--batch=100]
 *
 *   --dry-run         Log what would be migrated without writing to Vercel KV.
 *   --key-prefix=...  Only migrate keys matching this prefix (default: all).
 *   --batch=100       SCAN batch size (default: 100). Higher = fewer round-trips.
 */

import { config } from 'dotenv';
config({ path: '.env.local' });
config({ path: '.env' });

import {
  UpstashKvClient,
  VercelKvClient,
  type KvClient,
} from '../src/lib/kv';

interface Args {
  dryRun: boolean;
  keyPrefix: string;
  batch: number;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    dryRun: false,
    keyPrefix: '',
    batch: 100,
  };
  for (const a of argv.slice(2)) {
    if (a === '--dry-run') args.dryRun = true;
    else if (a.startsWith('--key-prefix=')) args.keyPrefix = a.split('=')[1] ?? '';
    else if (a.startsWith('--batch=')) args.batch = Math.max(1, parseInt(a.split('=')[1] ?? '100', 10));
    else {
      console.warn(`[migrate] Unknown arg: ${a}`);
    }
  }
  return args;
}

interface UpstashScanResult {
  result?: [string[], string];
}

interface UpstashPttlResult {
  result?: number | string;
}

async function upstashScan(
  client: { command: (cmd: [string, ...string[]]) => Promise<{ result?: unknown }> },
  cursor: string,
  match: string,
  count: number,
): Promise<{ keys: string[]; nextCursor: string }> {
  // Upstash REST exposes SCAN via the pipeline endpoint. The result is
  // a 2-element array: [keys[], nextCursor]. Cursor "0" terminates the
  // iteration.
  const res = await client.command(['SCAN', cursor, 'MATCH', match, 'COUNT', String(count)]);
  const result = (res.result as unknown as [string[], string] | undefined) ?? [[], '0'];
  return {
    keys: Array.isArray(result[0]) ? result[0] : [],
    nextCursor: typeof result[1] === 'string' ? result[1] : '0',
  };
}

async function upstashPttl(
  client: { command: (cmd: [string, ...string[]]) => Promise<{ result?: unknown }> },
  key: string,
): Promise<number | null> {
  try {
    const res = await client.command(['PTTL', key]);
    const r = res.result as number | string | undefined;
    if (r === undefined || r === null) return null;
    const n = typeof r === 'number' ? r : parseInt(r, 10);
    if (!Number.isFinite(n) || n < 0) return null;
    // -1 = no expiry, -2 = key missing. Both map to "no TTL".
    return n;
  } catch {
    return null;
  }
}

async function migrate(): Promise<void> {
  const args = parseArgs(process.argv);

  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    throw new Error('UPSTASH_REDIS_REST_URL/TOKEN are required as the source.');
  }
  if (args.dryRun) {
    console.log('[migrate] DRY RUN — no writes will happen on the target.');
  } else if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) {
    throw new Error('KV_REST_API_URL/TOKEN are required as the target (omit with --dry-run).');
  }

  const source = new UpstashKvClient();
  // Use the public client for SCAN/PTTL via pipeline — UpstashKvClient
  // doesn't expose them, so we wrap with a tiny adapter.
  const sourceCommand = async (cmd: [string, ...string[]]) => {
    const { url, token } = {
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    };
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([cmd]),
    });
    if (!res.ok) throw new Error(`upstash_http_${res.status}`);
    const json = (await res.json()) as Array<{ result?: unknown; error?: string }>;
    const entry = json[0];
    if (!entry) throw new Error('upstash_empty_response');
    if (entry.error) throw new Error(`upstash_${entry.error}`);
    return { result: entry.result };
  };

  const target: KvClient | null = args.dryRun ? null : new VercelKvClient();

  console.log(`[migrate] Source: ${source.label}`);
  if (target) console.log(`[migrate] Target: ${target.label}`);
  console.log(`[migrate] Prefix: ${args.keyPrefix || '(all)'}, batch: ${args.batch}`);

  let cursor = '0';
  let total = 0;
  let migrated = 0;
  let skipped = 0;
  let failed = 0;
  const startedAt = Date.now();

  do {
    const scan: UpstashScanResult = await (async () => {
      const r = await sourceCommand(['SCAN', cursor, 'MATCH', args.keyPrefix || '*', 'COUNT', String(args.batch)]);
      return { result: r.result as unknown as [string[], string] | undefined };
    })();
    const [keys, nextCursor] = scan.result ?? [[], '0'];
    cursor = nextCursor;
    total += keys.length;

    for (const key of keys) {
      try {
        const value = await source.get<unknown>(key);
        if (value === null) {
          skipped += 1;
          continue;
        }
        const pttl = await upstashPttl({ command: sourceCommand }, key);
        // -1 (no expiry) and -2 (missing) → write without TTL.
        const ttlSec = pttl !== null && pttl > 0 ? Math.ceil(pttl / 1000) : undefined;

        if (target) {
          // Idempotency check — don't overwrite fresher values that landed
          // on the target after the source snapshot was taken.
          const existing = await target.get<unknown>(key);
          if (existing !== null) {
            skipped += 1;
            continue;
          }
          await target.set(key, value, ttlSec);
        }
        migrated += 1;
      } catch (err) {
        failed += 1;
        console.warn(`[migrate] failed: ${key}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    process.stdout.write(
      `\r[migrate] scanned=${total} migrated=${migrated} skipped=${skipped} failed=${failed} ` +
        `cursor=${cursor === '0' ? 'done' : cursor}`,
    );
  } while (cursor !== '0' && cursor !== undefined);

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `\n[migrate] Done in ${elapsedSec}s. ` +
      `total=${total} migrated=${migrated} skipped=${skipped} failed=${failed}`,
  );

  if (failed > 0) {
    console.warn(`[migrate] ${failed} keys failed — re-run with the same args to retry.`);
    process.exitCode = 1;
  }
}

migrate().catch((err) => {
  console.error(`[migrate] Aborted: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

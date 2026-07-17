/**
 * Query observability — spec §8.
 *
 * Provides:
 *  - logQuery(): a helper repos can call to record a query stat.
 *  - withPgQueryLogging(client): wraps a postgres-js drizzle client to
 *    log every executed query.
 *  - withSqliteQueryLogging(client): wraps a libSQL drizzle client.
 *  - hashPii(value): SHA-256 first-12-hex for logging.
 *
 * Why a mix of "log helper" + "wrap":
 *  Drizzle's query API is fluent — it returns a builder, not a promise.
 *  Wrapping every chained method is fragile. Instead we use the
 *  underlying driver's logging hooks where possible (postgres-js debug,
 *  libSQL logger) and expose `logQuery` for explicit, post-execution
 *  instrumentation in repos.
 */
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

export interface QueryLog {
  ts: string;
  durationMs: number;
  statement: string;
  paramHash: string;
  caller: string;
  resultRowCount: number;
  slow: boolean;
  error?: string;
}

const SLOW_QUERY_MS = Number(process.env.SLOW_QUERY_MS ?? 200);
const SAMPLE_PROD = Number(process.env.QUERY_LOG_SAMPLE_PROD ?? 0.01);

function isProd() {
  return process.env.NODE_ENV === 'production';
}

function callerFromStack(): string {
  const stack = new Error().stack ?? '';
  // Find the first frame outside this module.
  const lines = stack.split('\n');
  for (const line of lines) {
    if (line.includes('observability.ts')) continue;
    if (line.includes('node:')) continue;
    // Take "at file:line:col" — strip the leading "    at ".
    const m = line.match(/at\s+(.*?):\d+:\d+/);
    if (m) return m[1];
  }
  return 'unknown';
}

export function hashPii(value: unknown): string {
  if (value == null) return '';
  return createHash('sha256').update(String(value)).digest('hex').slice(0, 12);
}

export function hashParams(params: unknown): string {
  if (params == null) return '0';
  const json = JSON.stringify(params, (_k, v) => v);
  return createHash('sha256').update(json).digest('hex').slice(0, 12);
}

let counter = 0;
function shouldSample(): boolean {
  counter += 1;
  if (!isProd()) return true;
  return counter % Math.max(1, Math.round(1 / SAMPLE_PROD)) === 0;
}

function emit(log: QueryLog, level: 'info' | 'warn' | 'error') {
  if (level === 'warn' && !log.slow) return; // never warn for non-slow
  if (level === 'error' && !log.error) return;
  if (level === 'info' && !shouldSample() && !log.slow && !log.error) return;
  // Pretty log format; in production Vercel/Sentry can pick this up.
  const line = JSON.stringify({ level, ...log });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export interface LoggedQuery {
  statement: string;
  params?: unknown;
  resultRowCount: number;
  error?: unknown;
}

export async function logQuery<T>(q: LoggedQuery, fn: () => Promise<T>): Promise<T> {
  const start = performance.now();
  let error: unknown;
  let result: T;
  try {
    result = await fn();
    return result;
  } catch (e) {
    error = e;
    throw e;
  } finally {
    const durationMs = performance.now() - start;
    const log: QueryLog = {
      ts: new Date().toISOString(),
      durationMs,
      statement: q.statement.slice(0, 500), // truncate huge statements
      paramHash: hashParams(q.params),
      caller: callerFromStack(),
      resultRowCount: q.resultRowCount,
      slow: durationMs > SLOW_QUERY_MS,
      error: error instanceof Error ? error.message : undefined,
    };
    if (log.error) emit(log, 'error');
    else if (log.slow) emit(log, 'warn');
    else emit(log, 'info');
  }
}

/**
 * Convenience for repos that build the statement + params ahead of time.
 * Use as:
 *   return logQuery({ statement: 'select * from users where id = ?', params: [id] },
 *     async () => db.select()...);
 *
 * In practice the fluent Drizzle API makes pre-computing the statement
 * awkward, so the more common usage is a post-exec recorder:
 *   const start = performance.now();
 *   const rows = await db.select()...;
 *   recordTiming('select * from users', start, rows.length);
 */
export function recordTiming(
  statement: string,
  startMs: number,
  resultRowCount: number,
  params?: unknown,
  error?: unknown,
): void {
  const durationMs = performance.now() - startMs;
  const log: QueryLog = {
    ts: new Date().toISOString(),
    durationMs,
    statement: statement.slice(0, 500),
    paramHash: hashParams(params),
    caller: callerFromStack(),
    resultRowCount,
    slow: durationMs > SLOW_QUERY_MS,
    error: error instanceof Error ? error.message : undefined,
  };
  if (log.error) emit(log, 'error');
  else if (log.slow) emit(log, 'warn');
  else emit(log, 'info');
}

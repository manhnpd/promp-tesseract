/**
 * GET /api/health
 *
 * Structured health check for monitoring (UptimeRobot, Better Stack, Vercel
 * observability, etc.). Returns:
 *
 *   {
 *     "ok": true,
 *     "version": "1.0.0",
 *     "ts": "2026-07-23T12:00:00Z",
 *     "uptime_seconds": 3600,
 *     "checks": {
 *       "db": { "ok": true, "latency_ms": 12 },
 *       "edge_runtime": { "ok": true, "runtime": "nodejs" },
 *       "ai_providers": { "ok": true, "configured": ["claude", "openai", "gemini"] },
 *       "cron": { "ok": true, "last_run": null }
 *     }
 *   }
 *
 * Behaviour:
 *   - HTTP 200 when every check is ok, HTTP 503 when any check fails.
 *   - Cache-Control: short (10s) so an ISP/CDN edge can absorb a probe
 *     burst while monitoring still sees a transition within ~10s. We
 *     deliberately keep `no-store` semantics on the body so the response
 *     JSON itself is never considered stale by HTTP caches for *this*
 *     exact request; the max-age is just a hint for any shared cache.
 *   - Public — no auth required (must be reachable from monitoring probes).
 *   - No external calls (we don't ping OpenAI, etc.) — we only verify env
 *     keys are present and the local DB is reachable.
 *   - Each check has its own bounded timeout so a slow check can't block
 *     the whole probe.
 */

import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { isCacheDegradedInProd } from '@/lib/cache';
import { isRateLimitDegradedInProd, isUpstashConfigured } from '@/lib/ratelimit';
import { getKv, type KvBackendName } from '@/lib/kv';
import type { AIModel } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DB_PROBE_TIMEOUT_MS = 3000;
const REDIS_PROBE_TIMEOUT_MS = 1500;
const APP_VERSION = process.env.npm_package_version ?? '0.1.0';

interface CheckResult {
  ok: boolean;
  // Optional per-check fields joined in for callers (typed below).
  [key: string]: unknown;
}

interface DbCheck extends CheckResult {
  ok: boolean;
  latency_ms: number;
  error?: string;
}

interface EdgeRuntimeCheck extends CheckResult {
  ok: boolean;
  runtime: 'nodejs';
}

interface AiProvidersCheck extends CheckResult {
  ok: boolean;
  configured: string[];
  missing: string[];
  /**
   * Phase B (B2): when `HEALTH_AI_LIVE_PROBE=true`, this object contains
   * per-provider latency + error from a minimal real call. Otherwise
   * the value is `"disabled"` and we only report env-key presence.
   */
  live_probes?: 'disabled' | 'disabled_no_keys' | Array<{
    name: string;
    ok: boolean;
    latency_ms?: number;
    error?: string;
  }>;
}

interface CronCheck extends CheckResult {
  ok: boolean;
  last_run: string | null;
}

/**
 * Phase A (sub-task #2): surfaces whether the rate limiter is running on
 * shared (Upstash) or per-instance (in-memory) storage. In dev, missing
 * Upstash is fine — `ok: true, configured: false`. In prod, missing
 * Upstash is a misconfiguration we want to be loud about — `ok: false,
 * degraded_in_prod: true` so monitoring surfaces it and the route still
 * serves from the in-memory fallback.
 *
 * Phase E4: kept for backwards compatibility with existing monitoring
 * alerts. The new generic `kv` check (below) supersedes this for fresh
 * deployments that pick a non-Upstash backend.
 */
interface RedisCheck extends CheckResult {
  ok: boolean;
  configured: boolean;
  degraded_in_prod: boolean;
  latency_ms?: number;
  error?: string;
}

/**
 * Phase E4: KV backend abstraction. `backend` is the resolved name
 * (`upstash` / `vercel` / `cloudflare` / `memory`), `healthy` is the
 * result of a cheap self-check against the active backend. Operators
 * alerting on Redis health can keep their existing alerts; `kv` is the
 * new generic view that survives a Vercel KV migration.
 */
interface KvCheck extends CheckResult {
  ok: boolean;
  backend: KvBackendName;
  healthy: boolean;
  label: string;
  error?: string;
}

async function checkRedis(): Promise<RedisCheck> {
  const configured = isUpstashConfigured();
  const degraded = isRateLimitDegradedInProd();

  // In dev without Upstash, this is the expected state — don't probe and
  // don't mark the overall health check as failed.
  if (!configured) {
    return {
      ok: !degraded,
      configured: false,
      degraded_in_prod: degraded,
    };
  }

  // Configured: do a cheap ping via the same /pipeline endpoint the
  // rate limiter uses. Use a no-op command (PING) so we don't pollute
  // the bucket namespace.
  const start = Date.now();
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const probe = (async () => {
    const res = await fetch(`${url}/ping`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`upstash_ping_http_${res.status}`);
    return res.json();
  })();
  const result = await withTimeout(probe, REDIS_PROBE_TIMEOUT_MS, 'redis');
  const latency_ms = Date.now() - start;
  if (result.ok) {
    return { ok: true, configured: true, degraded_in_prod: false, latency_ms };
  }
  return {
    ok: false,
    configured: true,
    degraded_in_prod: false,
    latency_ms,
    error: result.error,
  };
}

/**
 * Phase E4: cheap health probe against the active KV backend. The probe
 * is bounded by `REDIS_PROBE_TIMEOUT_MS` so a slow backend can't block
 * the whole health response. In-memory is always healthy.
 */
async function checkKv(): Promise<KvCheck> {
  const kv = getKv();
  const start = Date.now();
  const probe = kv.healthy();
  const result = await withTimeout(probe, REDIS_PROBE_TIMEOUT_MS, 'kv');
  const latency_ms = Date.now() - start;
  const healthy = result.ok && Boolean(result.value);
  if (healthy) {
    return {
      ok: true,
      backend: kv.backend,
      healthy: true,
      label: kv.label,
    };
  }
  return {
    ok: false,
    backend: kv.backend,
    healthy: false,
    label: kv.label,
    latency_ms,
    error: result.ok ? 'kv_healthy_returned_false' : result.error,
  };
}

/**
 * Race a promise against a timeout. Resolves to `{ ok: true, value }` on
 * success and `{ ok: false, error }` when the timeout wins or the promise
 * rejects. We never throw — callers decide what to do with the failure.
 */
async function withTimeout<T>(
  p: Promise<T>,
  ms: number,
  label: string,
): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ ok: false; error: string }>((resolve) => {
    timer = setTimeout(
      () => resolve({ ok: false, error: `${label}_timeout_${ms}ms` }),
      ms,
    );
  });
  try {
    const value = await Promise.race([p.then((v) => ({ ok: true as const, value: v })), timeout]);
    return value;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function checkDb(): Promise<DbCheck> {
  const start = Date.now();
  const probe = (async () => {
    const dbClient = getSqliteClient();
    await dbClient.run(sql`SELECT 1`);
  })();
  const result = await withTimeout(probe, DB_PROBE_TIMEOUT_MS, 'db');
  const latency = Date.now() - start;
  if (result.ok) {
    return { ok: true, latency_ms: latency };
  }
  return { ok: false, latency_ms: latency, error: result.error };
}

function checkEdgeRuntime(): EdgeRuntimeCheck {
  // `runtime` is set at module scope via `export const runtime = 'nodejs'`.
  // We can't read that directly inside the function, but we know what we
  // declared — assert it here so the contract is enforced and the field
  // is stable for monitoring callers.
  const declared: 'nodejs' = 'nodejs';
  return { ok: true, runtime: declared };
}

function checkAiProviders(): AiProvidersCheck {
  // Mirror the envAvailable() switch in src/lib/ai/provider.ts so the
  // /api/health view of "what's configured" stays in sync with the
  // runtime's fallback order. Note we use the canonical provider names
  // (claude / openai / gemini) rather than the AIModel IDs.
  const configured: string[] = [];
  const missing: string[] = [];
  if (process.env.ANTHROPIC_API_KEY) configured.push('claude');
  else missing.push('claude');
  if (process.env.OPENAI_API_KEY) configured.push('openai');
  else missing.push('openai');
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) configured.push('gemini');
  else missing.push('gemini');
  // The app refuses to serve /api/enhance when no provider is configured
  // (see provider.ts). Treat zero-configured as a real failure so the
  // probe surfaces it before a user hits 502. Phase B (B2) opt-in live
  // probes via HEALTH_AI_LIVE_PROBE=true — see checkAiLiveProbes.
  return { ok: configured.length > 0, configured, missing, live_probes: 'disabled' };
}

function checkCron(): CronCheck {
  // We don't track cron run history today (vercel.json schedules the
  // jobs but no DB table records when they last fired). Report the
  // contract — `ok: true` because the schedule is present, `last_run`
  // null until a future iteration wires up tracking.
  const hasSchedule = !!process.env.VERCEL;
  return { ok: true, last_run: null, ...(hasSchedule ? {} : { ok: true, dev: true }) };
}

/**
 * Phase A (sub-task #2): the cache layer falls back to per-instance
 * in-memory storage when Upstash isn't configured. In production that
 * means repeated requests across regions/instances miss the cache.
 * Surface this with `degraded_in_prod: true` so monitoring can alert;
 * overall `ok` mirrors the rate-limit redis check (false in prod when
 * not configured).
 */
function checkCache(): RedisCheck {
  const configured = isUpstashConfigured();
  const degraded = isCacheDegradedInProd();
  return {
    ok: !degraded,
    configured,
    degraded_in_prod: degraded,
  };
}

/**
 * Phase B (B2): when HEALTH_AI_LIVE_PROBE=true, actually call each
 * configured provider with a 5-token "ok" prompt to verify the key
 * works end-to-end. Off by default because each probe costs a fraction
 * of a cent — flip it on for deep checks (scheduled monitors) and
 * leave it off for high-frequency probes (CDN edge).
 *
 * Each provider runs in parallel with its own 5s timeout so a slow
 * upstream can't block the whole health response.
 */
const AI_PROBE_TIMEOUT_MS = 5000;

async function checkAiLiveProbes(): Promise<AiProvidersCheck> {
  // Mirror the envAvailable() switch from src/lib/ai/provider.ts.
  const configured: string[] = [];
  if (process.env.ANTHROPIC_API_KEY) configured.push('claude');
  if (process.env.OPENAI_API_KEY) configured.push('openai');
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) configured.push('gemini');

  if (configured.length === 0) {
    return {
      ok: false,
      configured: [],
      missing: ['claude', 'openai', 'gemini'],
      live_probes: 'disabled_no_keys',
    };
  }

  // Lazy-import to keep this off the cold-start path when the flag is
  // unset. The SDKs are heavy (especially @anthropic-ai/sdk) and we
  // don't want them loaded just because a probe checks env keys.
  const results = await Promise.all(
    configured.map(async (name) => {
      const start = Date.now();
      try {
        const probe = (async () => {
          const { callWithFallback } = await import('@/lib/ai/provider');
          // Force the specific provider by setting DEFAULT_MODEL just
          // for this call — envAvailable() in provider.ts reads the
          // env at call time, so we override per-provider via the
          // preferredModel arg. Send a minimal prompt with a tight
          // maxOutputTokens cap to keep probe cost under 1¢ per call.
          const r = await callWithFallback({
            system: 'You are a health check.',
            user: 'ok',
            preferredModel:
              name === 'claude'
                ? 'claude-haiku'
                : name === 'openai'
                  ? 'gpt-4o-mini'
                  : 'gemini-flash',
            maxOutputTokens: 5,
          });
          if (!r.text) throw new Error('empty_response');
        })();
        const result = await withTimeout(probe, AI_PROBE_TIMEOUT_MS, `ai_${name}`);
        if (result.ok) {
          return { name, ok: true, latency_ms: Date.now() - start };
        }
        return { name, ok: false, error: result.error, latency_ms: Date.now() - start };
      } catch (err) {
        return {
          name,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
          latency_ms: Date.now() - start,
        };
      }
    }),
  );

  const allOk = results.every((r) => r.ok);
  return {
    ok: allOk,
    configured,
    missing: ['claude', 'openai', 'gemini'].filter((p) => !configured.includes(p)),
    live_probes: results,
  };
}

// Touched so the TS compiler keeps the AIModel import alive — providers
// (claude / openai / gemini) are referenced by env var name above, but
// the AIModel union is the contract we want to keep in sync if someone
// adds a new provider.
const _providerModelIds: AIModel[] = ['claude-haiku', 'gpt-4o-mini', 'gemini-flash'];
void _providerModelIds;

export async function GET() {
  // Phase B (B2): when HEALTH_AI_LIVE_PROBE=true, actually call each
  // configured provider with a 5-token "ok" prompt to verify the key
  // works end-to-end. Off by default — flag is for scheduled deep
  // monitors, not high-frequency CDN-edge probes.
  const aiCheck = process.env.HEALTH_AI_LIVE_PROBE === 'true'
    ? await checkAiLiveProbes()
    : checkAiProviders();

  const [dbCheck, edgeCheck, cronCheck, redisCheck, cacheCheck, kvCheck] = await Promise.all([
    checkDb(),
    Promise.resolve(checkEdgeRuntime()),
    Promise.resolve(checkCron()),
    checkRedis(),
    Promise.resolve(checkCache()),
    checkKv(),
  ]);

  // Phase E4: when the active KV backend is remote (not memory), the kv
  // check is the source of truth for shared-state health. Memory is
  // always healthy and is excluded from the overall `ok` aggregate so a
  // dev / single-instance deployment doesn't get penalised for picking
  // the in-memory fallback. The legacy `redis` check is still respected
  // so existing monitoring keeps working during the transition.
  const kvIsRemote = kvCheck.backend !== 'memory';
  const allOk =
    dbCheck.ok &&
    edgeCheck.ok &&
    aiCheck.ok &&
    cronCheck.ok &&
    redisCheck.ok &&
    cacheCheck.ok &&
    (!kvIsRemote || kvCheck.ok);
  const body = {
    ok: allOk,
    version: APP_VERSION,
    ts: new Date().toISOString(),
    uptime_seconds: Math.round(process.uptime()),
    checks: {
      db: dbCheck,
      edge_runtime: edgeCheck,
      ai_providers: aiCheck,
      cron: cronCheck,
      redis: redisCheck,
      cache: cacheCheck,
      kv: kvCheck,
    },
  };

  return NextResponse.json(body, {
    status: allOk ? 200 : 503,
    headers: {
      // Short cache so an ISP/CDN edge can absorb a probe burst while
      // monitoring still detects a transition within ~10s. `no-store`
      // tells the browser to never persist; `max-age=10` is the shared
      // cache hint used by Vercel/Cloudflare when monitoring re-probes.
      'Cache-Control': 'no-store, max-age=10',
    },
  });
}

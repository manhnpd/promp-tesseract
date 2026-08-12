/**
 * CRON_SECRET authentication helper.
 *
 * Centralizes the Bearer-token check used by every `/api/cron/*` route so the
 * security policy stays in one place:
 *
 *   - **Production** (`NODE_ENV === 'production'`): `CRON_SECRET` MUST be set
 *     or the route returns 503 `server_misconfigured`. This is the
 *     "fail-closed" posture — a missing secret never silently opens the door
 *     to /api/cron/webhook-fail-rate, /api/cron/dunning-run, etc.
 *
 *   - **Development / test**: missing `CRON_SECRET` is allowed through so a
 *     developer can `curl -X POST http://localhost:3000/api/cron/...` without
 *     configuring secrets.
 *
 *   - **Both**: when `CRON_SECRET` IS set, the request must carry a matching
 *     `Authorization: Bearer <secret>` header. Wrong / missing token → 401.
 *
 * Usage in a route handler:
 *
 * ```ts
 * export async function POST(req: NextRequest) {
 *   const denied = requireCronAuth(req);
 *   if (denied) return denied;
 *   // ... rest of handler
 * }
 * ```
 */

import { NextResponse, type NextRequest } from 'next/server';

/**
 * Check `Authorization: Bearer <CRON_SECRET>` on a cron request.
 *
 * Returns `null` when the request is allowed through (caller continues
 * with its handler). Returns a `NextResponse` (401 unauthorized or 503
 * server_misconfigured) when the request must be rejected — caller
 * should immediately return that response without further work.
 *
 * `env` defaults to `process.env`; tests can inject a mutable record to
 * avoid fighting the readonly `ProcessEnv` typing.
 */
export function requireCronAuth(
  req: NextRequest,
  env: Record<string, string | undefined> = process.env as unknown as Record<string, string | undefined>,
): NextResponse | null {
  const cronSecret = env.CRON_SECRET;
  const isProd = env.NODE_ENV === 'production';

  // Fail-closed posture for production: refuse to serve if the secret is
  // missing rather than silently allowing unauthenticated access. This
  // protects against the deployment mistake of "I forgot to set the env
  // var in prod" — without this guard, every cron endpoint would expose
  // email-sending, payment-failure alerting, and webhook failure detection
  // to the public internet.
  if (isProd && !cronSecret) {
    return NextResponse.json(
      {
        error: 'server_misconfigured',
        hint: 'CRON_SECRET required in production',
      },
      { status: 503 },
    );
  }

  // Dev / test: allow unauthenticated calls so the developer workflow
  // (`curl -X POST .../api/cron/foo`) keeps working without setup.
  if (!cronSecret) return null;

  // Both environments: enforce Bearer matches when secret is configured.
  const auth = req.headers.get('authorization') ?? '';
  const supplied = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : auth;
  if (supplied !== cronSecret) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  return null;
}

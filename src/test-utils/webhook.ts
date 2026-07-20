/**
 * Webhook test helper — Phase 2.
 *
 * Spins up a minimal NextRequest-shaped object for the integration
 * tests under src/app/api (route.test.ts files). Keeps the surface
 * narrow so adding more webhook handlers later does not require
 * extending this helper for every new field.
 *
 * Usage:
 *   import { mockNextRequest, signPayOS, signStripe } from '@/test-utils/webhook';
 *   const req = mockNextRequest({ rawBody: '...' });
 *   const res = await POST(req);
 */

import type { NextRequest } from 'next/server';

export interface MockReqOpts {
  /** Raw body string -- fed to req.text(). */
  rawBody?: string;
  /** JSON body -- fed to req.json(). If rawBody is set, takes precedence. */
  json?: unknown;
  /** Headers -- fed to req.headers.get(key). */
  headers?: Record<string, string>;
  /** Query params -- fed to req.nextUrl.searchParams. */
  searchParams?: Record<string, string>;
  /** HTTP method -- defaults to POST. */
  method?: 'POST' | 'GET' | 'PUT' | 'DELETE';
}

export function mockNextRequest(opts: MockReqOpts = {}): NextRequest {
  const {
    rawBody,
    json,
    headers = {},
    searchParams = {},
    method = 'POST',
  } = opts;

  const url = new URL('http://localhost:3000/api/test');
  for (const [k, v] of Object.entries(searchParams)) {
    url.searchParams.set(k, v);
  }

  // Use the real Request class so req.text() and req.json() work
  // out of the box (NextRequest extends Request). We have to fall back
  // to a partial object if Request is unavailable in the runtime.
  const init: globalThis.RequestInit = { method, headers: new Headers(headers) };
  if (rawBody !== undefined) {
    init.body = rawBody;
  }
  const req = new Request(url.toString(), init) as unknown as NextRequest;

  // If a JSON body was supplied separately, monkey-patch .json() to
  // return it without consuming the (potentially empty) raw body.
  if (json !== undefined && rawBody === undefined) {
    (req as unknown as { json: () => Promise<unknown> }).json = async () =>
      json;
  }

  // Map lowercase header names to whatever Request expects.
  for (const [k, v] of Object.entries(headers)) {
    try {
      (req.headers as Headers).set(k, v);
    } catch {
      /* some test runtimes don't allow mutating headers after construction */
    }
  }

  return req;
}

/* -------------------------------------------------------------------------- */
/*  Per-provider signature helpers                                            */
/* -------------------------------------------------------------------------- */

import { createHmac } from 'node:crypto';

/**
 * Sign a PayOS-style payload: HMAC-SHA256 over a sorted, encoded
 * key=value&... string. Mirrors signPayOS in src/lib/payment/payos.ts.
 */
export function signPayOS(sortedEncoded: string, checksumKey: string): string {
  return createHmac('sha256', checksumKey).update(sortedEncoded, 'utf-8').digest('hex');
}

/**
 * Encode an object the way PayOS expects: sort keys, URL-encode, replace
 * %20 with +, join with &.
 */
export function encodeForPayOS(
  params: Record<string, string | number | undefined>,
): string {
  const sorted = Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([k, v]) => `${k}=${encodeURIComponent(String(v)).replace(/%20/g, '+')}`,
    );
  return sorted.join('&');
}

/**
 * Build a Stripe-style signature header value for
 * stripe.webhooks.constructEvent.
 *
 * Per the Stripe docs, the header is:
 *   t=<unix>,v1=<hex hmac of "<t>.<rawBody>">
 *
 * We pin t to a fixed value to keep the timestamp window deterministic.
 */
export function signStripe(
  rawBody: string,
  secret: string,
  opts: { timestamp?: number } = {},
): string {
  const t = opts.timestamp ?? Math.floor(Date.now() / 1000);
  const sig = createHmac('sha256', secret)
    .update(`${t}.${rawBody}`, 'utf-8')
    .digest('hex');
  return `t=${t},v1=${sig}`;
}

/**
 * Build a webhook payload whose signature matches what PayOS would send.
 */
export function makePayOSPayload(
  data: Record<string, string | number>,
  checksumKey: string,
): {
  code: string;
  desc: string;
  data: Record<string, string | number>;
  signature: string;
} {
  const signature = signPayOS(encodeForPayOS(data), checksumKey);
  return {
    code: '00',
    desc: 'success',
    data,
    signature,
  };
}

/* -------------------------------------------------------------------------- */
/*  DB mock factory                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Tiny helper that returns a { queryOne, queryRun, queryAll } triple
 * backed by an in-memory map keyed by SQL fragment. Good enough for the
 * dedup INSERT/SELECT pattern in our webhook tests.
 *
 * Usage:
 *   vi.mock('@/lib/db', () => mockDb({}));
 */
export function mockDb(opts: {
  processedEvents?: Array<{ event_id: string; type: string; gateway: string }>;
  vietqrRows?: Array<{
    order_code: string;
    user_id: number;
    plan: 'pro' | 'team';
    amount_vnd: number;
    status: string;
  }>;
  saleRows?: Array<Record<string, unknown>>;
} = {}) {
  const processedEvents = new Map(
    (opts.processedEvents ?? []).map((e) => [e.event_id, e]),
  );

  return {
    db: {
      ready: async () => undefined,
      queryRun: async (sql: string, _args: unknown[] = []) => {
        // Match the processed_events dedup INSERT pattern.
        if (/INSERT OR IGNORE INTO processed_events/i.test(sql)) {
          return { changes: 1 };
        }
        return { changes: 0 };
      },
      queryOne: async (sql: string, _args: unknown[] = []) => {
        if (/FROM processed_events WHERE event_id = \?/i.test(sql)) {
          const id = _args[0] as string;
          return processedEvents.has(id) ? { 1: 1 } : null;
        }
        if (/FROM vietqr_payments WHERE order_code = \?/i.test(sql)) {
          const code = _args[0] as string;
          const row = (opts.vietqrRows ?? []).find((r) => r.order_code === code);
          return row
            ? {
                user_id: row.user_id,
                plan: row.plan,
                amount_vnd: row.amount_vnd,
                status: row.status,
              }
            : null;
        }
        return null;
      },
      queryAll: async (_sql: string, _args: unknown[] = []) => {
        return opts.saleRows ?? [];
      },
    },
    queryRun: async (sql: string, _args: unknown[] = []) => {
      if (/INSERT OR IGNORE INTO processed_events/i.test(sql)) {
        return { changes: 1 };
      }
      if (/UPDATE vietqr_payments/i.test(sql)) {
        return { changes: 1 };
      }
      return { changes: 0 };
    },
    queryOne: async (sql: string, _args: unknown[] = []) => {
      if (/FROM processed_events WHERE event_id = \?/i.test(sql)) {
        const id = _args[0] as string;
        return processedEvents.has(id) ? { 1: 1 } : null;
      }
      if (/FROM vietqr_payments WHERE order_code = \?/i.test(sql)) {
        const code = _args[0] as string;
        const row = (opts.vietqrRows ?? []).find((r) => r.order_code === code);
        return row
          ? {
              user_id: row.user_id,
              plan: row.plan,
              amount_vnd: row.amount_vnd,
              status: row.status,
            }
          : null;
      }
      return null;
    },
    queryAll: async (_sql: string, _args: unknown[] = []) => {
      return opts.saleRows ?? [];
    },
  };
}

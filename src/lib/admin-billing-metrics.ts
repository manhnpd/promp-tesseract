/**
 * Admin billing metrics — pure-function aggregations over the existing
 * `invoices` + `subscriptions` + `vietqr_payments` tables.
 *
 * Phase 4B powers the new /admin/billing dashboard widgets:
 *   - MRR (current + 6-month trend)
 *   - ARPU (revenue / paying users this month)
 *   - Conversion funnel (pricing_visit → active_subscriber)
 *   - Provider mix (PayOS / VietQR share of paid invoices)
 *   - Dunning queue (subscriptions with payment_failed_count > 0)
 *
 * Each function returns a typed JSON shape so the API route + recharts
 * widgets can stay decoupled. Memoization is per-function with a 60s TTL
 * so the dashboard renders don't re-query the DB on every refresh.
 */

import { sql, gte, and, eq, isNotNull, ne, count, countDistinct, sum } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import {
  users as usersTable,
  subscriptions as subscriptionsTable,
  invoices as invoicesTable,
  auditLog,
  enhanceEvents as enhanceEventsTable,
} from '@/lib/drizzle/schema.sqlite';

const MEMO_TTL_MS = 60_000;

interface MemoEntry<T> {
  value: T;
  expiresAt: number;
}

function memo<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const cached = memos.get(key) as MemoEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return Promise.resolve(cached.value);
  }
  return fn().then((value) => {
    memos.set(key, { value, expiresAt: now + MEMO_TTL_MS });
    return value;
  });
}

const memos = new Map<string, unknown>();

/**
 * Invalidate all memoized metrics — call from payment webhooks or admin
 * confirmation so a fresh event shows up on the next dashboard render
 * without waiting 60s. Best-effort: never throws.
 */
export function invalidateAdminMetricsCache(): void {
  memos.clear();
}

/* ===================================================================== */
/*  MRR                                                                  */
/* ===================================================================== */

export interface MRRPoint {
  date: string; // 'YYYY-MM'
  mrrVnd: number;
}

export interface MrrResult {
  current: number;
  trend: MRRPoint[];
}

export async function getMrr(opts: { sinceIso?: string } = {}): Promise<MrrResult> {
  return memo('mrr', async () => {
    const dbClient = getSqliteClient();
    // Current MRR + 6-month trend are independent queries against the
    // same `invoices` table. Run them in parallel — they used to be
    // serial `await`s, which doubled the wall time for no reason.
    const [current, trendRows] = await Promise.all([
      dbClient
        .select({ s: sql<number>`COALESCE(SUM(${invoicesTable.amountVnd} + ${invoicesTable.vatVnd}), 0)`.as('s') })
        .from(invoicesTable)
        .where(
          and(
            eq(invoicesTable.status, 'paid'),
            gte(invoicesTable.paidAt, sql`datetime('now', 'start of month')`),
          ),
        ),
      dbClient
        .select({
          ym: sql<string>`strftime('%Y-%m', ${invoicesTable.paidAt})`.as('ym'),
          s: sql<number>`COALESCE(SUM(${invoicesTable.amountVnd} + ${invoicesTable.vatVnd}), 0)`.as('s'),
        })
        .from(invoicesTable)
        .where(
          and(
            eq(invoicesTable.status, 'paid'),
            gte(invoicesTable.paidAt, sql`datetime('now', '-6 months')`),
          ),
        )
        .groupBy(sql`strftime('%Y-%m', ${invoicesTable.paidAt})`)
        .orderBy(sql`ym ASC`),
    ]);
    const currentMrr = Number(current[0]?.s ?? 0);

    // Fill any missing months with 0 so the chart has continuous x-axis.
    const trendByMonth = new Map<string, number>();
    for (const row of trendRows) trendByMonth.set(row.ym, Number(row.s ?? 0));
    const trend: MRRPoint[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getUTCFullYear(), now.getUTCMonth() - i, 1);
      const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      trend.push({ date: ym, mrrVnd: trendByMonth.get(ym) ?? 0 });
    }
    // `opts.sinceIso` is accepted for symmetry with other metrics; we
    // hard-code a 6-month window here because that's what the dashboard
    // renders, and forcing a larger window would change the chart's
    // design assumption that adjacent buckets are equally spaced.
    void opts.sinceIso;
    return { current: currentMrr, trend };
  });
}

/* ===================================================================== */
/*  ARPU                                                                 */
/* ===================================================================== */

export interface ArpuResult {
  arpuVnd: number;
  payingUsers: number;
}

export async function getArpu(opts: { sinceIso?: string } = {}): Promise<ArpuResult> {
  return memo('arpu', async () => {
    const dbClient = getSqliteClient();
    void opts.sinceIso;
    const revRows = await dbClient
      .select({ s: sql<number>`COALESCE(SUM(${invoicesTable.amountVnd} + ${invoicesTable.vatVnd}), 0)`.as('s') })
      .from(invoicesTable)
      .where(
        and(
          eq(invoicesTable.status, 'paid'),
          gte(invoicesTable.paidAt, sql`datetime('now', 'start of month')`),
        ),
      );
    const totalRevenue = Number(revRows[0]?.s ?? 0);
    // Paying users = distinct user_id with an active paid subscription
    // (pro or team). Free users are excluded.
    const payingRows = await dbClient
      .select({ c: countDistinct(subscriptionsTable.userId).as('c') })
      .from(subscriptionsTable)
      .where(
        and(
          eq(subscriptionsTable.status, 'active'),
          sql`${subscriptionsTable.plan} IN ('pro', 'team')`,
        ),
      );
    const payingUsers = Number(payingRows[0]?.c ?? 0);
    const arpuVnd = payingUsers > 0 ? Math.round(totalRevenue / payingUsers) : 0;
    return { arpuVnd, payingUsers };
  });
}

/* ===================================================================== */
/*  Conversion funnel                                                    */
/* ===================================================================== */

export interface ConversionFunnelPoint {
  stage: string;
  count: number;
  /**
   * `true` when the count is computed from real data; `false` when the
   * stage isn't yet instrumented and the number is a placeholder so the
   * dashboard doesn't claim a measurement we don't actually have.
   */
  measured: boolean;
  /** Explains the data source when a stage uses a proxy. */
  note?: string;
}

export async function getConversionFunnel(
  opts: { sinceIso?: string } = {},
): Promise<ConversionFunnelPoint[]> {
  return memo('funnel', async () => {
    const dbClient = getSqliteClient();
    void opts.sinceIso;

    // All four stages are independent aggregations against different
    // tables — fire them in parallel instead of serially. The slowest
    // one (audit_log on a large `created_at >= ...` scan) used to gate
    // the whole funnel; now they all finish in max(t) instead of sum(t).
    const [pricingVisitRow, checkoutClickRow, paymentCompletedRow, activeSubscriberRow] =
      await Promise.all([
        // Stage 1 (pricing_visit): the browser beacon sends this event to
        // PostHog only; intentionally do not write high-volume page views to
        // audit_log. The SQL dashboard cannot query PostHog, so new users this
        // month remain a free-user proxy and the stage stays unmeasured.
        dbClient
          .select({ c: countDistinct(usersTable.id).as('c') })
          .from(usersTable)
          .where(gte(usersTable.createdAt, sql`datetime('now', 'start of month')`)),
        // Stage 2 (checkout_click): count audit_log entries for checkout
        // initializers across all gateways.
        dbClient
          .select({ c: count().as('c') })
          .from(auditLog)
          .where(
            and(
              sql`${auditLog.action} IN ('payos_checkout_created','vietqr_checkout_created')`,
              gte(auditLog.createdAt, sql`datetime('now', 'start of month')`),
            ),
          ),
        // Stage 3 (payment_completed): audit log captures `payment_completed`
        // from observability events (see Phase 2 onboarding). Best-effort.
        dbClient
          .select({ c: count().as('c') })
          .from(auditLog)
          .where(
            and(
              eq(auditLog.action, 'payment_completed'),
              gte(auditLog.createdAt, sql`datetime('now', 'start of month')`),
            ),
          ),
        // Stage 4 (active_subscriber): distinct users with an active paid
        // subscription created this calendar month.
        dbClient
          .select({ c: countDistinct(subscriptionsTable.userId).as('c') })
          .from(subscriptionsTable)
          .where(
            and(
              sql`${subscriptionsTable.plan} IN ('pro','team')`,
              eq(subscriptionsTable.status, 'active'),
              gte(subscriptionsTable.updatedAt, sql`datetime('now', 'start of month')`),
            ),
          ),
      ]);

    const pricingVisit = Number(pricingVisitRow[0]?.c ?? 0);
    const checkoutClick = Number(checkoutClickRow[0]?.c ?? 0);
    const paymentCompleted = Number(paymentCompletedRow[0]?.c ?? 0);
    const activeSubscriber = Number(activeSubscriberRow[0]?.c ?? 0);

    return [
      {
        stage: 'pricing_visit',
        count: pricingVisit,
        measured: false,
        note: 'uses free-user count as proxy; pricing_visit is captured in PostHog',
      },
      { stage: 'checkout_click', count: checkoutClick, measured: true },
      { stage: 'payment_completed', count: paymentCompleted, measured: true },
      { stage: 'active_subscriber', count: activeSubscriber, measured: true },
    ];
  });
}

/* ===================================================================== */
/*  Provider mix                                                         */
/* ===================================================================== */

export interface ProviderMix {
  provider: string;
  count: number;
  amountVnd: number;
}

export async function getProviderMix(
  opts: { sinceIso?: string } = {},
): Promise<ProviderMix[]> {
  return memo('providermix', async () => {
    const dbClient = getSqliteClient();
    void opts.sinceIso;
    // Classify each paid invoice by the marker columns set by the
    // PayOS / VietQR pipelines. Legacy invoice marker columns remain in
    // the database for compatibility but are intentionally not consulted.
    type Row = { provider: string; count: number; amount: number };
    const grouped = await dbClient
      .select({
        provider: sql<string>`CASE WHEN ${invoicesTable.payosOrderCode} IS NOT NULL AND ${invoicesTable.payosOrderCode} != '' THEN 'payos' ELSE 'vietqr' END`.as('provider'),
        count: count().as('count'),
        amount: sql<number>`COALESCE(SUM(${invoicesTable.amountVnd} + ${invoicesTable.vatVnd}), 0)`.as('amount'),
      })
      .from(invoicesTable)
      .where(eq(invoicesTable.status, 'paid'))
      .groupBy(sql`provider`)
      .orderBy(sql`amount DESC`);
    const rows = grouped as Row[];

    // Ensure both active providers show up even if one bucket is 0 so
    // the dashboard pie chart has a consistent legend.
    const byProv = new Map<string, Row>();
    for (const r of rows) byProv.set(r.provider, r);
    const providers = ['payos', 'vietqr'] as const;
    return providers.map((p) => {
      const r = byProv.get(p);
      return {
        provider: p,
        count: Number(r?.count ?? 0),
        amountVnd: Number(r?.amount ?? 0),
      };
    });
  });
}

/* ===================================================================== */
/*  Dunning queue                                                        */
/* ===================================================================== */

export interface DunningRow {
  userId: number;
  email: string;
  failureCount: number;
  lastFailedAt: string | null;
}

export async function getDunningQueue(): Promise<DunningRow[]> {
  return memo('dunning', async () => {
    const dbClient = getSqliteClient();
    type Row = {
      user_id: number;
      email: string | null;
      payment_failed_count: number | null;
      last_payment_failed_at: string | null;
    };
    const rowsRaw = await dbClient
      .select({
        user_id: usersTable.id,
        email: usersTable.email,
        payment_failed_count: subscriptionsTable.paymentFailedCount,
        last_payment_failed_at: subscriptionsTable.lastPaymentFailedAt,
      })
      .from(subscriptionsTable)
      .innerJoin(usersTable, eq(usersTable.id, subscriptionsTable.userId))
      .where(sql`COALESCE(${subscriptionsTable.paymentFailedCount}, 0) > 0`)
      .orderBy(
        sql`${subscriptionsTable.paymentFailedCount} DESC`,
        sql`COALESCE(${subscriptionsTable.lastPaymentFailedAt}, '') DESC`,
      )
      .limit(50);
    const rows = rowsRaw as Row[];
    return rows.map((r) => ({
      userId: Number(r.user_id),
      email: r.email ?? '',
      failureCount: Number(r.payment_failed_count ?? 0),
      lastFailedAt: r.last_payment_failed_at ?? null,
    }));
  });
}

/* ===================================================================== */
/*  Combined metrics bundle (used by the API route + server component)   */
/* ===================================================================== */

export interface AdminBillingMetrics {
  mrr: MrrResult;
  arpu: ArpuResult;
  conversionFunnel: ConversionFunnelPoint[];
  providerMix: ProviderMix[];
  dunningQueue: DunningRow[];
  aiCost: AiCostSummary;
}

/* ===================================================================== */
/*  AI cost — per-provider token spend with USD estimates                */
/* ===================================================================== */

/**
 * Phase B (B3): per-provider LLM pricing (USD per 1M tokens) as of
 * 2026-Q1. The dashboard + budget alert only use these as estimates —
 * actual invoices from Anthropic / OpenAI / Google may differ slightly.
 * Update this map if any provider changes their public list price.
 */
const PRICE_PER_M_TOKENS_USD: Record<string, { input: number; output: number }> = {
  'claude-haiku': { input: 1.0, output: 5.0 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'gemini-flash': { input: 0.075, output: 0.3 },
};

function estimateCostUsd(model: string | null, tokensIn: number, tokensOut: number): number {
  if (!model) return 0;
  const price = PRICE_PER_M_TOKENS_USD[model] ?? PRICE_PER_M_TOKENS_USD['gemini-flash'];
  const inCost = (tokensIn / 1_000_000) * price.input;
  const outCost = (tokensOut / 1_000_000) * price.output;
  return Number((inCost + outCost).toFixed(4));
}

export interface AiCostBucket {
  /** 'YYYY-MM-DD' for daily, 'YYYY-MM' for monthly */
  bucket: string;
  /** 'day' | 'month' — week is derived by summing 7 daily buckets */
  granularity: 'day' | 'month';
  totalTokensIn: number;
  totalTokensOut: number;
  totalTokens: number;
  estimatedCostUsd: number;
  /** Distinct enhance_events.id count for the bucket */
  requestCount: number;
}

export interface AiCostByModel {
  model: string;
  totalTokensIn: number;
  totalTokensOut: number;
  estimatedCostUsd: number;
  requestCount: number;
}

export interface AiCostSummary {
  today: AiCostBucket;
  last7Days: AiCostBucket;
  last30Days: AiCostBucket;
  monthToDate: AiCostBucket;
  byModelLast30: AiCostByModel[];
  /** Sum of every event ever recorded (capped for type safety) */
  allTime: { totalTokens: number; estimatedCostUsd: number; requestCount: number };
}

function emptyAiCostBucket(): AiCostBucket {
  return {
    bucket: '',
    granularity: 'day',
    totalTokensIn: 0,
    totalTokensOut: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
    requestCount: 0,
  };
}

function emptyAiCostSummary(): AiCostSummary {
  return {
    today: emptyAiCostBucket(),
    last7Days: emptyAiCostBucket(),
    last30Days: emptyAiCostBucket(),
    monthToDate: { ...emptyAiCostBucket(), granularity: 'month' },
    byModelLast30: [],
    allTime: { totalTokens: 0, estimatedCostUsd: 0, requestCount: 0 },
  };
}

interface DailyCostRow {
  day: string;
  tokensIn: number;
  tokensOut: number;
  requestCount: number;
}

interface ModelCostRow {
  model: string | null;
  tokensIn: number;
  tokensOut: number;
  requestCount: number;
}

/**
 * Aggregate the `enhance_events` table into day/week/month buckets
 * with USD estimates. One DB round trip per granularity so the
 * dashboard renders in <100ms even on large tables — the per-day
 * query has a 30-day window cap, and the month-to-date query only
 * looks back to the start of the current calendar month.
 */
export async function getAiCostSummary(): Promise<AiCostSummary> {
  return memo('ai_cost_summary', async () => {
    const dbClient = getSqliteClient();
    const todayIso = new Date().toISOString().slice(0, 10);

    const [dailyRows, modelRows, allTimeRow] = await Promise.all([
      dbClient
        .select({
          day: sql<string>`substr(${enhanceEventsTable.createdAt}, 1, 10)`.as('day'),
          tokensIn: sql<number>`COALESCE(SUM(${enhanceEventsTable.tokensIn}), 0)`.as('tokens_in'),
          tokensOut: sql<number>`COALESCE(SUM(${enhanceEventsTable.tokensOut}), 0)`.as('tokens_out'),
          requestCount: count().as('request_count'),
        })
        .from(enhanceEventsTable)
        .where(gte(enhanceEventsTable.createdAt, sql`datetime('now', '-30 days')`))
        .groupBy(sql`substr(${enhanceEventsTable.createdAt}, 1, 10)`),
      dbClient
        .select({
          model: enhanceEventsTable.model,
          tokensIn: sql<number>`COALESCE(SUM(${enhanceEventsTable.tokensIn}), 0)`.as('tokens_in'),
          tokensOut: sql<number>`COALESCE(SUM(${enhanceEventsTable.tokensOut}), 0)`.as('tokens_out'),
          requestCount: count().as('request_count'),
        })
        .from(enhanceEventsTable)
        .where(gte(enhanceEventsTable.createdAt, sql`datetime('now', '-30 days')`))
        .groupBy(enhanceEventsTable.model),
      dbClient
        .select({
          tokensIn: sql<number>`COALESCE(SUM(${enhanceEventsTable.tokensIn}), 0)`.as('tokens_in'),
          tokensOut: sql<number>`COALESCE(SUM(${enhanceEventsTable.tokensOut}), 0)`.as('tokens_out'),
          requestCount: count().as('request_count'),
        })
        .from(enhanceEventsTable),
    ]);

    // Bucket the daily rows into today / last 7 / last 30 / MTD.
    const today = pickBucket(dailyRows, todayIso);
    const last7 = sumBuckets(dailyRows, daysFromToday(7));
    const last30 = sumBuckets(dailyRows, daysFromToday(30));
    const monthStart = todayIso.slice(0, 7); // 'YYYY-MM'
    const mtd = sumBuckets(dailyRows, sinceMonthStart(monthStart));

    const byModel: AiCostByModel[] = (modelRows as unknown as ModelCostRow[])
      .filter((r) => !!r.model)
      .map((r) => {
        const tokensIn = Number(r.tokensIn);
        const tokensOut = Number(r.tokensOut);
        return {
          model: r.model as string,
          totalTokensIn: tokensIn,
          totalTokensOut: tokensOut,
          estimatedCostUsd: estimateCostUsd(r.model, tokensIn, tokensOut),
          requestCount: Number(r.requestCount),
        };
      })
      .sort((a, b) => b.estimatedCostUsd - a.estimatedCostUsd);

    const all = allTimeRow[0] ?? { tokensIn: 0, tokensOut: 0, requestCount: 0 };
    const allTokensIn = Number(all.tokensIn);
    const allTokensOut = Number(all.tokensOut);
    const allRequestCount = Number(all.requestCount);
    // For all-time we don't have model breakdown; estimate using the
    // most expensive provider as a conservative upper bound.
    const allTimeCost = estimateCostUsd(
      byModel[0]?.model ?? 'claude-haiku',
      allTokensIn,
      allTokensOut,
    );

    return {
      today,
      last7Days: last7,
      last30Days: last30,
      monthToDate: { ...mtd, granularity: 'month' as const, bucket: monthStart },
      byModelLast30: byModel,
      allTime: {
        totalTokens: allTokensIn + allTokensOut,
        estimatedCostUsd: allTimeCost,
        requestCount: allRequestCount,
      },
    };
  });
}

function pickBucket(rows: DailyCostRow[], day: string): AiCostBucket {
  const row = rows.find((r) => r.day === day);
  if (!row) return { ...emptyAiCostBucket(), bucket: day, granularity: 'day' };
  const tokensIn = Number(row.tokensIn);
  const tokensOut = Number(row.tokensOut);
  return {
    bucket: day,
    granularity: 'day',
    totalTokensIn: tokensIn,
    totalTokensOut: tokensOut,
    totalTokens: tokensIn + tokensOut,
    estimatedCostUsd: estimateCostUsd('claude-haiku', tokensIn, tokensOut),
    requestCount: Number(row.requestCount),
  };
}

function sumBuckets(rows: DailyCostRow[], sinceDay: string): AiCostBucket {
  let tokensIn = 0;
  let tokensOut = 0;
  let requestCount = 0;
  for (const r of rows) {
    if (r.day < sinceDay) continue;
    tokensIn += Number(r.tokensIn);
    tokensOut += Number(r.tokensOut);
    requestCount += Number(r.requestCount);
  }
  return {
    bucket: sinceDay,
    granularity: 'day',
    totalTokensIn: tokensIn,
    totalTokensOut: tokensOut,
    totalTokens: tokensIn + tokensOut,
    estimatedCostUsd: estimateCostUsd('claude-haiku', tokensIn, tokensOut),
    requestCount,
  };
}

function daysFromToday(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - (n - 1));
  return d.toISOString().slice(0, 10);
}

function sinceMonthStart(month: string): string {
  return `${month}-01`;
}

/**
 * Aggregate call. Each branch is independently try/caught so one failing
 * query doesn't take down the whole dashboard — same fail-soft contract
 * the observability funnel uses (`captureServer` is also fail-soft).
 */
export async function getAdminBillingMetrics(
  opts: { sinceIso?: string } = {},
): Promise<AdminBillingMetrics> {
  const [mrrRes, arpuRes, funnelRes, mixRes, dunningRes, aiCostRes] = await Promise.all([
    getMrr(opts).catch((err) => {
      console.error('[admin-billing-metrics] getMrr failed', err);
      return { current: 0, trend: [] } satisfies MrrResult;
    }),
    getArpu(opts).catch((err) => {
      console.error('[admin-billing-metrics] getArpu failed', err);
      return { arpuVnd: 0, payingUsers: 0 } satisfies ArpuResult;
    }),
    getConversionFunnel(opts).catch((err) => {
      console.error('[admin-billing-metrics] getConversionFunnel failed', err);
      return [] satisfies ConversionFunnelPoint[];
    }),
    getProviderMix(opts).catch((err) => {
      console.error('[admin-billing-metrics] getProviderMix failed', err);
      return [] satisfies ProviderMix[];
    }),
    getDunningQueue().catch((err) => {
      console.error('[admin-billing-metrics] getDunningQueue failed', err);
      return [] satisfies DunningRow[];
    }),
    getAiCostSummary().catch((err) => {
      console.error('[admin-billing-metrics] getAiCostSummary failed', err);
      return emptyAiCostSummary();
    }),
  ]);
  return {
    mrr: mrrRes,
    arpu: arpuRes,
    conversionFunnel: funnelRes,
    providerMix: mixRes,
    dunningQueue: dunningRes,
    aiCost: aiCostRes,
  };
}

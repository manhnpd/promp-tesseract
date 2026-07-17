/**
 * Marketplace queries — listings + sales + payouts + Stripe Connect accounts.
 * All write paths use parameterized SQL via queryRun; reads via queryOne/queryAll.
 */

import { queryAll, queryOne, queryRun } from '@/lib/db';

export type ListingStatus = 'draft' | 'published' | 'unlisted' | 'removed';

export interface MarketplaceListing {
  id: number;
  seller_id: number;
  title: string;
  description: string;
  prompt_body: string;
  category: string;
  tags: string[];
  price_cents: number;
  currency: string;
  status: ListingStatus;
  preview_lines: number;
  view_count: number;
  purchase_count: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  seller_name?: string | null;
  seller_email?: string;
}

export interface StripeConnectAccount {
  user_id: number;
  stripe_account_id: string;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  details_submitted: boolean;
  country: string | null;
  default_currency: string | null;
  created_at: string;
  updated_at: string;
}

export interface MarketplaceSale {
  id: number;
  listing_id: number;
  buyer_id: number;
  seller_id: number;
  payment_method: 'stripe' | 'vnpay' | 'momo' | 'sepay' | 'mock';
  stripe_payment_intent_id: string | null;
  vnpay_txn_ref: string | null;
  momo_order_id: string | null;
  momo_trans_id: string | null;
  sepay_order_id: string | null;
  sepay_reference: string | null;
  amount_cents: number;
  platform_fee_cents: number;
  currency: string;
  status: 'pending' | 'succeeded' | 'refunded' | 'failed';
  disputed_at: string | null;
  refund_id: string | null;
  refunded_at: string | null;
  refund_reason: string | null;
  license_granted_at: string | null;
  created_at: string;
}

function rowToListing(r: Record<string, unknown>): MarketplaceListing {
  return {
    id: Number(r.id),
    seller_id: Number(r.seller_id),
    title: String(r.title),
    description: String(r.description),
    prompt_body: String(r.prompt_body),
    category: String(r.category),
    tags: (() => {
      try {
        const parsed = JSON.parse(String(r.tags ?? '[]'));
        return Array.isArray(parsed) ? parsed.map(String) : [];
      } catch {
        return [];
      }
    })(),
    price_cents: Number(r.price_cents),
    currency: String(r.currency),
    status: r.status as ListingStatus,
    preview_lines: Number(r.preview_lines ?? 5),
    view_count: Number(r.view_count ?? 0),
    purchase_count: Number(r.purchase_count ?? 0),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
    published_at: r.published_at ? String(r.published_at) : null,
    seller_name: r.seller_name ? String(r.seller_name) : null,
    seller_email: r.seller_email ? String(r.seller_email) : undefined,
  };
}

export async function dataCreateListing(args: {
  sellerId: number;
  title: string;
  description: string;
  promptBody: string;
  category: string;
  tags: string[];
  priceCents: number;
  currency: string;
  previewLines: number;
}): Promise<MarketplaceListing> {
  const result = await queryRun(
    `INSERT INTO marketplace_listings (seller_id, title, description, prompt_body, category, tags, price_cents, currency, preview_lines)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      args.sellerId,
      args.title,
      args.description,
      args.promptBody,
      args.category,
      JSON.stringify(args.tags),
      args.priceCents,
      args.currency,
      args.previewLines,
    ],
  );
  return (await dataGetListing(Number(result.lastInsertRowid), args.sellerId))!;
}

export async function dataUpdateListing(args: {
  id: number;
  sellerId: number;
  patch: Partial<Pick<MarketplaceListing, 'title' | 'description' | 'prompt_body' | 'category' | 'tags' | 'price_cents' | 'preview_lines' | 'status'>>;
}): Promise<boolean> {
  // Verify ownership first
  const existing = await dataGetListing(args.id, args.sellerId);
  if (!existing || existing.seller_id !== args.sellerId) return false;

  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  const map: Record<string, string | number | null | undefined> = {
    title: args.patch.title,
    description: args.patch.description,
    prompt_body: args.patch.prompt_body,
    category: args.patch.category,
    tags: args.patch.tags ? JSON.stringify(args.patch.tags) : undefined,
    price_cents: args.patch.price_cents,
    preview_lines: args.patch.preview_lines,
    status: args.patch.status,
  };
  for (const [k, v] of Object.entries(map)) {
    if (v !== undefined) {
      fields.push(`${k} = ?`);
      values.push(v);
    }
  }
  if (fields.length === 0) return true;
  if (args.patch.status === 'published' && !existing.published_at) {
    fields.push('published_at = datetime(\'now\')');
  }
  fields.push('updated_at = datetime(\'now\')');
  values.push(args.id, args.sellerId);

  await queryRun(
    `UPDATE marketplace_listings SET ${fields.join(', ')} WHERE id = ? AND seller_id = ?`,
    values,
  );
  return true;
}

export async function dataGetListing(id: number, requesterId: number): Promise<MarketplaceListing | null> {
  const row = await queryOne<Record<string, unknown>>(
    `SELECT l.*, u.name AS seller_name, u.email AS seller_email
     FROM marketplace_listings l
     LEFT JOIN users u ON u.id = l.seller_id
     WHERE l.id = ?`,
    [id],
  );
  if (!row) return null;
  const listing = rowToListing(row);
  // Owners can see their own listings in any status; others only published
  if (listing.seller_id !== requesterId && listing.status !== 'published') return null;
  // Bump view count best-effort (fire-and-forget) — exclude owner
  if (listing.seller_id !== requesterId) {
    void queryRun(
      `UPDATE marketplace_listings SET view_count = view_count + 1 WHERE id = ?`,
      [id],
    ).catch(() => {/* noop */});
  }
  return listing;
}

export async function dataListPublishedListings(opts: {
  category?: string;
  search?: string;
  limit?: number;
  offset?: number;
  sort?: 'newest' | 'popular' | 'price_asc' | 'price_desc';
} = {}): Promise<MarketplaceListing[]> {
  const limit = opts.limit ?? 30;
  const offset = opts.offset ?? 0;
  const sort = opts.sort ?? 'newest';

  const whereParts: string[] = [`l.status = 'published'`];
  const args: Array<string | number> = [];

  if (opts.category && opts.category !== 'all') {
    whereParts.push('l.category = ?');
    args.push(opts.category);
  }
  if (opts.search?.trim()) {
    whereParts.push('(l.title LIKE ? OR l.description LIKE ? OR l.tags LIKE ?)');
    const needle = `%${opts.search.trim()}%`;
    args.push(needle, needle, needle);
  }

  let order = 'l.published_at DESC';
  if (sort === 'popular') order = 'l.purchase_count DESC, l.view_count DESC';
  else if (sort === 'price_asc') order = 'l.price_cents ASC';
  else if (sort === 'price_desc') order = 'l.price_cents DESC';

  const rows = await queryAll<Record<string, unknown>>(
    `SELECT l.*, u.name AS seller_name, u.email AS seller_email
     FROM marketplace_listings l
     LEFT JOIN users u ON u.id = l.seller_id
     WHERE ${whereParts.join(' AND ')}
     ORDER BY ${order}
     LIMIT ? OFFSET ?`,
    [...args, limit, offset],
  );
  return rows.map(rowToListing);
}

export async function dataListSellerListings(sellerId: number): Promise<MarketplaceListing[]> {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT l.*, u.name AS seller_name, u.email AS seller_email
     FROM marketplace_listings l
     LEFT JOIN users u ON u.id = l.seller_id
     WHERE l.seller_id = ?
     ORDER BY l.updated_at DESC`,
    [sellerId],
  );
  return rows.map(rowToListing);
}

// Stripe Connect accounts
export async function dataGetConnectAccount(userId: number): Promise<StripeConnectAccount | null> {
  const row = await queryOne<Record<string, unknown>>(
    `SELECT * FROM stripe_connect_accounts WHERE user_id = ?`,
    [userId],
  );
  if (!row) return null;
  return {
    user_id: Number(row.user_id),
    stripe_account_id: String(row.stripe_account_id),
    charges_enabled: Number(row.charges_enabled) === 1,
    payouts_enabled: Number(row.payouts_enabled) === 1,
    details_submitted: Number(row.details_submitted) === 1,
    country: row.country ? String(row.country) : null,
    default_currency: row.default_currency ? String(row.default_currency) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function dataUpsertConnectAccount(args: {
  userId: number;
  stripeAccountId: string;
  chargesEnabled?: boolean;
  payoutsEnabled?: boolean;
  detailsSubmitted?: boolean;
  country?: string | null;
  defaultCurrency?: string | null;
}): Promise<void> {
  const existing = await dataGetConnectAccount(args.userId);
  if (existing) {
    await queryRun(
      `UPDATE stripe_connect_accounts
       SET charges_enabled = ?, payouts_enabled = ?, details_submitted = ?, country = ?, default_currency = ?, updated_at = datetime('now')
       WHERE user_id = ?`,
      [
        args.chargesEnabled ? 1 : 0,
        args.payoutsEnabled ? 1 : 0,
        args.detailsSubmitted ? 1 : 0,
        args.country ?? null,
        args.defaultCurrency ?? null,
        args.userId,
      ],
    );
  } else {
    await queryRun(
      `INSERT INTO stripe_connect_accounts (user_id, stripe_account_id, charges_enabled, payouts_enabled, details_submitted, country, default_currency)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        args.userId,
        args.stripeAccountId,
        args.chargesEnabled ? 1 : 0,
        args.payoutsEnabled ? 1 : 0,
        args.detailsSubmitted ? 1 : 0,
        args.country ?? null,
        args.defaultCurrency ?? null,
      ],
    );
  }
}

// Sales
export interface CreateSaleArgs {
  listingId: number;
  buyerId: number;
  sellerId: number;
  amountCents: number;
  platformFeeCents: number;
  currency: string;
  paymentMethod: 'stripe' | 'vnpay' | 'momo' | 'sepay' | 'mock';
  stripePaymentIntentId?: string | null;
  vnpayTxnRef?: string | null;
  momoOrderId?: string | null;
  sepayOrderId?: string | null;
}

export async function dataCreateSale(args: CreateSaleArgs): Promise<MarketplaceSale> {
  const result = await queryRun(
    `INSERT INTO marketplace_sales (listing_id, buyer_id, seller_id, stripe_payment_intent_id, payment_method, vnpay_txn_ref, momo_order_id, sepay_order_id, amount_cents, platform_fee_cents, currency, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      args.listingId,
      args.buyerId,
      args.sellerId,
      args.stripePaymentIntentId ?? null,
      args.paymentMethod,
      args.vnpayTxnRef ?? null,
      args.momoOrderId ?? null,
      args.sepayOrderId ?? null,
      args.amountCents,
      args.platformFeeCents,
      args.currency,
    ],
  );
  return (await queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE id = ?`,
    [Number(result.lastInsertRowid)],
  ))!;
}

/**
 * Mark a Stripe sale as succeeded (called from webhook via PaymentIntent id).
 */
export async function dataMarkSaleSucceeded(paymentIntentId: string): Promise<MarketplaceSale | null> {
  await queryRun(
    `UPDATE marketplace_sales SET status = 'succeeded', license_granted_at = datetime('now') WHERE stripe_payment_intent_id = ?`,
    [paymentIntentId],
  );
  const sale = await queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE stripe_payment_intent_id = ?`,
    [paymentIntentId],
  );
  if (sale) {
    await queryRun(
      `UPDATE marketplace_listings SET purchase_count = purchase_count + 1 WHERE id = ?`,
      [sale.listing_id],
    );
  }
  return sale;
}

/**
 * Mark a VNPay sale as succeeded (called from IPN via vnp_TxnRef).
 * Idempotent — re-running on an already-succeeded sale is a no-op.
 *
 * Critical #11: uses a conditional UPDATE on status='pending' to make
 * the success+increment atomic. The previous read-then-write allowed
 * two concurrent IPN retries to both pass the 'succeeded?' check and
 * both increment purchase_count, double-counting the sale.
 */
export async function dataMarkVnpaySaleSucceeded(txnRef: string): Promise<MarketplaceSale | null> {
  const r = await queryRun(
    `UPDATE marketplace_sales
        SET status = 'succeeded', license_granted_at = datetime('now')
      WHERE vnpay_txn_ref = ? AND status = 'pending'`,
    [txnRef],
  );
  const existing = await queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE vnpay_txn_ref = ?`,
    [txnRef],
  );
  if (!existing) return null;
  if (r.changes === 0) return existing; // already succeeded or wrong state
  await queryRun(
    `UPDATE marketplace_listings SET purchase_count = purchase_count + 1 WHERE id = ?`,
    [existing.listing_id],
  );
  return (await queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE vnpay_txn_ref = ?`,
    [txnRef],
  ))!;
}

/**
 * Mark a VNPay sale as failed.
 */
export async function dataMarkVnpaySaleFailed(txnRef: string, _responseCode?: string): Promise<MarketplaceSale | null> {
  await queryRun(
    `UPDATE marketplace_sales SET status = 'failed' WHERE vnpay_txn_ref = ?`,
    [txnRef],
  );
  return queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE vnpay_txn_ref = ?`,
    [txnRef],
  );
}

export async function dataGetSaleByVnpayTxnRef(txnRef: string): Promise<MarketplaceSale | null> {
  return queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE vnpay_txn_ref = ?`,
    [txnRef],
  );
}

/**
 * Mark a MoMo sale as succeeded (called from IPN via orderId).
 * Idempotent — re-running on already-succeeded sale is a no-op.
 *
 * Critical #11: conditional UPDATE on status='pending' (same pattern as
 * dataMarkVnpaySaleSucceeded) — eliminates the read-then-write race that
 * could double-increment purchase_count under concurrent IPN retries.
 */
export async function dataMarkMomoSaleSucceeded(
  orderId: string,
  transId?: string,
): Promise<MarketplaceSale | null> {
  const sql = transId
    ? `UPDATE marketplace_sales
         SET status = 'succeeded', license_granted_at = datetime('now'), momo_trans_id = ?
       WHERE momo_order_id = ? AND status = 'pending'`
    : `UPDATE marketplace_sales
         SET status = 'succeeded', license_granted_at = datetime('now')
       WHERE momo_order_id = ? AND status = 'pending'`;
  const args = transId ? [transId, orderId] : [orderId];
  const r = await queryRun(sql, args);
  const existing = await queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE momo_order_id = ?`,
    [orderId],
  );
  if (!existing) return null;
  if (r.changes === 0) return existing;
  await queryRun(
    `UPDATE marketplace_listings SET purchase_count = purchase_count + 1 WHERE id = ?`,
    [existing.listing_id],
  );
  return (await queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE momo_order_id = ?`,
    [orderId],
  ))!;
}

export async function dataMarkMomoSaleFailed(orderId: string, _resultCode?: number): Promise<MarketplaceSale | null> {
  await queryRun(
    `UPDATE marketplace_sales SET status = 'failed' WHERE momo_order_id = ?`,
    [orderId],
  );
  return queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE momo_order_id = ?`,
    [orderId],
  );
}

export async function dataGetSaleByMomoOrderId(orderId: string): Promise<MarketplaceSale | null> {
  return queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE momo_order_id = ?`,
    [orderId],
  );
}

/**
 * Mark a SePay sale as succeeded (called from webhook via orderId).
 * Idempotent.
 *
 * Critical #11: conditional UPDATE on status='pending' (same pattern as
 * dataMarkVnpaySaleSucceeded) — eliminates the read-then-write race that
 * could double-increment purchase_count under concurrent webhook retries.
 */
export async function dataMarkSepaySaleSucceeded(
  orderId: string,
  reference?: string,
): Promise<MarketplaceSale | null> {
  const sql = reference
    ? `UPDATE marketplace_sales
         SET status = 'succeeded', license_granted_at = datetime('now'), sepay_reference = ?
       WHERE sepay_order_id = ? AND status = 'pending'`
    : `UPDATE marketplace_sales
         SET status = 'succeeded', license_granted_at = datetime('now')
       WHERE sepay_order_id = ? AND status = 'pending'`;
  const args = reference ? [reference, orderId] : [orderId];
  const r = await queryRun(sql, args);
  const existing = await queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE sepay_order_id = ?`,
    [orderId],
  );
  if (!existing) return null;
  if (r.changes === 0) return existing;
  await queryRun(
    `UPDATE marketplace_listings SET purchase_count = purchase_count + 1 WHERE id = ?`,
    [existing.listing_id],
  );
  return (await queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE sepay_order_id = ?`,
    [orderId],
  ))!;
}

export async function dataMarkSepaySaleFailed(orderId: string): Promise<MarketplaceSale | null> {
  await queryRun(
    `UPDATE marketplace_sales SET status = 'failed' WHERE sepay_order_id = ?`,
    [orderId],
  );
  return queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE sepay_order_id = ?`,
    [orderId],
  );
}

export async function dataGetSaleBySepayOrderId(orderId: string): Promise<MarketplaceSale | null> {
  return queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE sepay_order_id = ?`,
    [orderId],
  );
}

/**
 * Mark a sale as disputed (chargeback filed by buyer).
 * Records the timestamp so the admin can review.
 */
export async function dataGetSaleById(saleId: number): Promise<MarketplaceSale | null> {
  return queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE id = ?`,
    [saleId],
  );
}

export async function dataMarkSaleDisputed(saleId: number): Promise<void> {
  await queryRun(
    `UPDATE marketplace_sales SET disputed_at = datetime('now') WHERE id = ?`,
    [saleId],
  );
}

/** Clear disputed flag (when dispute is resolved and we won). */
export async function dataClearSaleDisputed(saleId: number): Promise<void> {
  await queryRun(
    `UPDATE marketplace_sales SET disputed_at = NULL WHERE id = ?`,
    [saleId],
  );
}

/** Mark a sale as refunded (admin-triggered or Stripe automatic). */
export async function dataMarkSaleRefunded(
  saleId: number,
  refundId: string,
  reason?: string,
): Promise<MarketplaceSale | null> {
  await queryRun(
    `UPDATE marketplace_sales SET status = 'refunded', refund_id = ?, refunded_at = datetime('now'), refund_reason = ? WHERE id = ?`,
    [refundId, reason ?? null, saleId],
  );
  // Decrement purchase count on the listing
  const sale = await queryOne<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE id = ?`,
    [saleId],
  );
  if (sale) {
    await queryRun(
      `UPDATE marketplace_listings SET purchase_count = MAX(0, purchase_count - 1) WHERE id = ?`,
      [sale.listing_id],
    );
  }
  return sale;
}

export async function dataListSalesForSeller(sellerId: number): Promise<MarketplaceSale[]> {
  return queryAll<MarketplaceSale>(
    `SELECT * FROM marketplace_sales WHERE seller_id = ? ORDER BY created_at DESC LIMIT 50`,
    [sellerId],
  );
}

export async function dataSellerEarnings(sellerId: number): Promise<{
  totalSales: number;
  totalRevenueCents: number;
  totalPlatformFeeCents: number;
  pendingPayoutsCents: number;
}> {
  const row = await queryOne<{
    total_sales: number;
    total_revenue: number | null;
    total_platform: number | null;
    pending_payouts: number | null;
  }>(
    `SELECT COUNT(*) AS total_sales,
            COALESCE(SUM(amount_cents), 0) AS total_revenue,
            COALESCE(SUM(platform_fee_cents), 0) AS total_platform,
            COALESCE(SUM(CASE WHEN status = 'succeeded' THEN amount_cents - platform_fee_cents ELSE 0 END), 0) AS pending_payouts
     FROM marketplace_sales
     WHERE seller_id = ? AND status IN ('succeeded','pending')`,
    [sellerId],
  );
  return {
    totalSales: Number(row?.total_sales ?? 0),
    totalRevenueCents: Number(row?.total_revenue ?? 0),
    totalPlatformFeeCents: Number(row?.total_platform ?? 0),
    pendingPayoutsCents: Number(row?.pending_payouts ?? 0),
  };
}
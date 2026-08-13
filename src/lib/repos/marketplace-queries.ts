/**
 * Marketplace queries repository — Phase A (sub-task #1e.9).
 *
 * Drizzle port of `src/lib/marketplace/queries.ts` (25 functions).
 * Public API preserved 1:1. The Critical #11 atomic "mark succeeded +
 * increment purchase_count" pattern is preserved via conditional
 * UPDATE on status='pending' — the same race protection the legacy
 * SQL provided.
 */
import { and, desc, eq, inArray, like, or, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { marketplaceListings, marketplaceSales, users } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

// ───────────────────────────────────────────────────────────────────────
//  Types
// ───────────────────────────────────────────────────────────────────────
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

export interface MarketplaceSale {
  id: number;
  listing_id: number;
  buyer_id: number;
  seller_id: number;
  payment_method: 'vnpay' | 'momo' | 'sepay' | 'stripe';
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

export interface CreateSaleArgs {
  listingId: number;
  buyerId: number;
  sellerId: number;
  amountCents: number;
  platformFeeCents: number;
  currency: string;
  /** Includes 'stripe' for legacy rows. New sales are always one of
   *  the 3 active VN gateways. */
  paymentMethod: 'vnpay' | 'momo' | 'sepay' | 'stripe';
  vnpayTxnRef?: string | null;
  momoOrderId?: string | null;
  sepayOrderId?: string | null;
}

/** Map a Drizzle row (camelCase) + joined user fields to the public snake_case shape. */
function rowToListing(
  r: typeof marketplaceListings.$inferSelect & {
    sellerName?: string | null;
    sellerEmail?: string | null;
  },
): MarketplaceListing {
  return {
    id: r.id,
    seller_id: r.sellerId,
    title: r.title,
    description: r.description,
    prompt_body: r.promptBody,
    category: r.category,
    tags: (() => {
      try {
        const parsed = JSON.parse(r.tags ?? '[]');
        return Array.isArray(parsed) ? parsed.map(String) : [];
      } catch {
        return [];
      }
    })(),
    price_cents: r.priceCents,
    currency: r.currency,
    status: r.status,
    preview_lines: r.previewLines,
    view_count: r.viewCount,
    purchase_count: r.purchaseCount,
    created_at: r.createdAt ?? '',
    updated_at: r.updatedAt ?? '',
    published_at: r.publishedAt,
    seller_name: r.sellerName ?? null,
    seller_email: r.sellerEmail ?? undefined,
  };
}

function rowToSale(r: typeof marketplaceSales.$inferSelect): MarketplaceSale {
  return {
    id: r.id,
    listing_id: r.listingId,
    buyer_id: r.buyerId,
    seller_id: r.sellerId,
    payment_method: r.paymentMethod,
    vnpay_txn_ref: r.vnpayTxnRef,
    momo_order_id: r.momoOrderId,
    momo_trans_id: r.momoTransId,
    sepay_order_id: r.sepayOrderId,
    sepay_reference: r.sepayReference,
    amount_cents: r.amountCents,
    platform_fee_cents: r.platformFeeCents,
    currency: r.currency,
    status: r.status,
    disputed_at: r.disputedAt,
    refund_id: r.refundId,
    refunded_at: r.refundedAt,
    refund_reason: r.refundReason,
    license_granted_at: r.licenseGrantedAt,
    created_at: r.createdAt ?? '',
  };
}

// ───────────────────────────────────────────────────────────────────────
//  Listings
// ───────────────────────────────────────────────────────────────────────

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
  try {
    const db = getSqliteClient();
    const inserted = await db
      .insert(marketplaceListings)
      .values({
        sellerId: args.sellerId,
        title: args.title,
        description: args.description,
        promptBody: args.promptBody,
        category: args.category,
        tags: JSON.stringify(args.tags),
        priceCents: args.priceCents,
        currency: args.currency,
        previewLines: args.previewLines,
      })
      .returning({ id: marketplaceListings.id });
    const created = await dataGetListing(inserted[0].id, args.sellerId);
    if (!created) throw new Error('Failed to load just-created listing');
    return created;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataUpdateListing(args: {
  id: number;
  sellerId: number;
  patch: Partial<Pick<MarketplaceListing, 'title' | 'description' | 'prompt_body' | 'category' | 'tags' | 'price_cents' | 'preview_lines' | 'status'>>;
}): Promise<boolean> {
  try {
    const existing = await dataGetListing(args.id, args.sellerId);
    if (!existing || existing.seller_id !== args.sellerId) return false;

    const db = getSqliteClient();
    const setSpec: Partial<typeof marketplaceListings.$inferInsert> = {};
    if (args.patch.title !== undefined) setSpec.title = args.patch.title;
    if (args.patch.description !== undefined) setSpec.description = args.patch.description;
    if (args.patch.prompt_body !== undefined) setSpec.promptBody = args.patch.prompt_body;
    if (args.patch.category !== undefined) setSpec.category = args.patch.category;
    if (args.patch.tags !== undefined) setSpec.tags = JSON.stringify(args.patch.tags);
    if (args.patch.price_cents !== undefined) setSpec.priceCents = args.patch.price_cents;
    if (args.patch.preview_lines !== undefined) setSpec.previewLines = args.patch.preview_lines;
    if (args.patch.status !== undefined) setSpec.status = args.patch.status;
    if (args.patch.status === 'published' && !existing.published_at) {
      setSpec.publishedAt = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` as never;
    }
    setSpec.updatedAt = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` as never;

    if (Object.keys(setSpec).length === 0) return true;
    await db
      .update(marketplaceListings)
      .set(setSpec)
      .where(
        and(
          eq(marketplaceListings.id, args.id),
          eq(marketplaceListings.sellerId, args.sellerId),
        ),
      );
    return true;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataGetListing(
  id: number,
  requesterId: number,
): Promise<MarketplaceListing | null> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select({
        listing: marketplaceListings,
        sellerName: users.name,
        sellerEmail: users.email,
      })
      .from(marketplaceListings)
      .leftJoin(users, eq(users.id, marketplaceListings.sellerId))
      .where(eq(marketplaceListings.id, id))
      .limit(1);
    if (rows.length === 0) return null;
    const listing = rowToListing({ ...rows[0].listing, sellerName: rows[0].sellerName, sellerEmail: rows[0].sellerEmail });
    if (listing.seller_id !== requesterId && listing.status !== 'published') return null;
    // Bump view count best-effort — exclude owner.
    if (listing.seller_id !== requesterId) {
      void db
        .update(marketplaceListings)
        .set({ viewCount: sql`${marketplaceListings.viewCount} + 1` })
        .where(eq(marketplaceListings.id, id))
        .catch(() => {/* noop */});
    }
    return listing;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataListPublishedListings(opts: {
  category?: string;
  search?: string;
  limit?: number;
  offset?: number;
  sort?: 'newest' | 'popular' | 'price_asc' | 'price_desc';
} = {}): Promise<MarketplaceListing[]> {
  try {
    const limit = opts.limit ?? 30;
    const offset = opts.offset ?? 0;
    const sort = opts.sort ?? 'newest';

    const db = getSqliteClient();
    const conditions = [eq(marketplaceListings.status, 'published')];
    if (opts.category && opts.category !== 'all') {
      conditions.push(eq(marketplaceListings.category, opts.category));
    }
    if (opts.search?.trim()) {
      const needle = `%${opts.search.trim()}%`;
      conditions.push(
        sql`(${marketplaceListings.title} LIKE ${needle} OR ${marketplaceListings.description} LIKE ${needle} OR ${marketplaceListings.tags} LIKE ${needle})`,
      );
    }

    const order = (() => {
      switch (sort) {
        case 'popular': return [desc(marketplaceListings.purchaseCount), desc(marketplaceListings.viewCount)];
        case 'price_asc': return [marketplaceListings.priceCents];
        case 'price_desc': return [desc(marketplaceListings.priceCents)];
        case 'newest':
        default: return [desc(marketplaceListings.publishedAt)];
      }
    })();

    const rows = await db
      .select({
        listing: marketplaceListings,
        sellerName: users.name,
        sellerEmail: users.email,
      })
      .from(marketplaceListings)
      .leftJoin(users, eq(users.id, marketplaceListings.sellerId))
      .where(and(...conditions))
      .orderBy(...(Array.isArray(order) ? order : [order]))
      .limit(limit)
      .offset(offset);
    return rows.map((r) => rowToListing({ ...r.listing, sellerName: r.sellerName, sellerEmail: r.sellerEmail }));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataListSellerListings(sellerId: number): Promise<MarketplaceListing[]> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select({
        listing: marketplaceListings,
        sellerName: users.name,
        sellerEmail: users.email,
      })
      .from(marketplaceListings)
      .leftJoin(users, eq(users.id, marketplaceListings.sellerId))
      .where(eq(marketplaceListings.sellerId, sellerId))
      .orderBy(desc(marketplaceListings.updatedAt));
    return rows.map((r) => rowToListing({ ...r.listing, sellerName: r.sellerName, sellerEmail: r.sellerEmail }));
  } catch (err) {
    throw asRepoError(err);
  }
}

// ───────────────────────────────────────────────────────────────────────
//  Sales
// ───────────────────────────────────────────────────────────────────────

export async function dataCreateSale(args: CreateSaleArgs): Promise<MarketplaceSale> {
  try {
    const db = getSqliteClient();
    const inserted = await db
      .insert(marketplaceSales)
      .values({
        listingId: args.listingId,
        buyerId: args.buyerId,
        sellerId: args.sellerId,
        paymentMethod: args.paymentMethod,
        vnpayTxnRef: args.vnpayTxnRef ?? null,
        momoOrderId: args.momoOrderId ?? null,
        sepayOrderId: args.sepayOrderId ?? null,
        amountCents: args.amountCents,
        platformFeeCents: args.platformFeeCents,
        currency: args.currency,
        status: 'pending',
      })
      .returning({ id: marketplaceSales.id });
    const rows = await db
      .select()
      .from(marketplaceSales)
      .where(eq(marketplaceSales.id, inserted[0].id))
      .limit(1);
    if (rows.length === 0) throw new Error('Failed to load just-created sale');
    return rowToSale(rows[0]);
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Mark a sale as succeeded + increment purchase_count. The legacy
 * Critical #11 fix is preserved: the UPDATE is conditional on
 * status='pending' so two concurrent IPN retries can't both pass
 * the success check and double-increment.
 */
async function markSucceededAndIncrement(
  saleId: number,
  listingId: number,
  txnColumn: 'vnpayTxnRef' | 'momoOrderId' | 'sepayOrderId',
  txnRef: string,
  extraSet?: Partial<typeof marketplaceSales.$inferInsert>,
): Promise<MarketplaceSale | null> {
  const db = getSqliteClient();
  const updateSet: Partial<typeof marketplaceSales.$inferInsert> = {
    status: 'succeeded',
    licenseGrantedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` as never,
    ...(extraSet ?? {}),
  };
  const r = await db
    .update(marketplaceSales)
    .set(updateSet)
    .where(
      and(
        eq(marketplaceSales[txnColumn], txnRef),
        eq(marketplaceSales.status, 'pending'),
      ),
    )
    .returning({ id: marketplaceSales.id });
  if (r.length > 0) {
    // Conditional UPDATE succeeded — increment purchase_count.
    await db
      .update(marketplaceListings)
      .set({ purchaseCount: sql`${marketplaceListings.purchaseCount} + 1` })
      .where(eq(marketplaceListings.id, listingId));
  }
  // Re-read the row in either case (idempotent return).
  const after = await db
    .select()
    .from(marketplaceSales)
    .where(eq(marketplaceSales[txnColumn], txnRef))
    .limit(1);
  return after[0] ? rowToSale(after[0]) : null;
}

async function findSaleBy(
  column: 'vnpayTxnRef' | 'momoOrderId' | 'sepayOrderId',
  ref: string,
): Promise<MarketplaceSale | null> {
  const db = getSqliteClient();
  const rows = await db
    .select()
    .from(marketplaceSales)
    .where(eq(marketplaceSales[column], ref))
    .limit(1);
  return rows[0] ? rowToSale(rows[0]) : null;
}

export async function dataMarkVnpaySaleSucceeded(txnRef: string): Promise<MarketplaceSale | null> {
  const existing = await findSaleBy('vnpayTxnRef', txnRef);
  if (!existing) return null;
  return markSucceededAndIncrement(existing.id, existing.listing_id, 'vnpayTxnRef', txnRef);
}

export async function dataMarkVnpaySaleFailed(_txnRef: string, _responseCode?: string): Promise<MarketplaceSale | null> {
  try {
    const db = getSqliteClient();
    await db
      .update(marketplaceSales)
      .set({ status: 'failed' })
      .where(eq(marketplaceSales.vnpayTxnRef, _txnRef));
    return findSaleBy('vnpayTxnRef', _txnRef);
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataGetSaleByVnpayTxnRef(txnRef: string): Promise<MarketplaceSale | null> {
  return findSaleBy('vnpayTxnRef', txnRef);
}

export async function dataMarkMomoSaleSucceeded(
  orderId: string,
  transId?: string,
): Promise<MarketplaceSale | null> {
  const existing = await findSaleBy('momoOrderId', orderId);
  if (!existing) return null;
  return markSucceededAndIncrement(
    existing.id, existing.listing_id, 'momoOrderId', orderId,
    transId ? { momoTransId: transId } : undefined,
  );
}

export async function dataMarkMomoSaleFailed(orderId: string, _resultCode?: number): Promise<MarketplaceSale | null> {
  try {
    const db = getSqliteClient();
    await db
      .update(marketplaceSales)
      .set({ status: 'failed' })
      .where(eq(marketplaceSales.momoOrderId, orderId));
    return findSaleBy('momoOrderId', orderId);
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataGetSaleByMomoOrderId(orderId: string): Promise<MarketplaceSale | null> {
  return findSaleBy('momoOrderId', orderId);
}

export async function dataMarkSepaySaleSucceeded(
  orderId: string,
  reference?: string,
): Promise<MarketplaceSale | null> {
  const existing = await findSaleBy('sepayOrderId', orderId);
  if (!existing) return null;
  return markSucceededAndIncrement(
    existing.id, existing.listing_id, 'sepayOrderId', orderId,
    reference ? { sepayReference: reference } : undefined,
  );
}

export async function dataMarkSepaySaleFailed(orderId: string): Promise<MarketplaceSale | null> {
  try {
    const db = getSqliteClient();
    await db
      .update(marketplaceSales)
      .set({ status: 'failed' })
      .where(eq(marketplaceSales.sepayOrderId, orderId));
    return findSaleBy('sepayOrderId', orderId);
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataGetSaleBySepayOrderId(orderId: string): Promise<MarketplaceSale | null> {
  return findSaleBy('sepayOrderId', orderId);
}

export async function dataGetSaleById(saleId: number): Promise<MarketplaceSale | null> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select()
      .from(marketplaceSales)
      .where(eq(marketplaceSales.id, saleId))
      .limit(1);
    return rows[0] ? rowToSale(rows[0]) : null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataMarkSaleDisputed(saleId: number): Promise<void> {
  try {
    const db = getSqliteClient();
    await db
      .update(marketplaceSales)
      .set({ disputedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` })
      .where(eq(marketplaceSales.id, saleId));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataClearSaleDisputed(saleId: number): Promise<void> {
  try {
    const db = getSqliteClient();
    await db
      .update(marketplaceSales)
      .set({ disputedAt: null })
      .where(eq(marketplaceSales.id, saleId));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataMarkSaleRefunded(
  saleId: number,
  refundId: string,
  reason?: string,
): Promise<MarketplaceSale | null> {
  try {
    const db = getSqliteClient();
    await db
      .update(marketplaceSales)
      .set({
        status: 'refunded',
        refundId,
        refundedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` as never,
        refundReason: reason ?? null,
      })
      .where(eq(marketplaceSales.id, saleId));
    const sale = await dataGetSaleById(saleId);
    if (sale) {
      // Decrement purchase_count with floor at 0 — Drizzle's sql`max(0, x - 1)`
      // is cleaner than a conditional UPDATE for this case.
      await db
        .update(marketplaceListings)
        .set({ purchaseCount: sql`MAX(0, ${marketplaceListings.purchaseCount} - 1)` as never })
        .where(eq(marketplaceListings.id, sale.listing_id));
    }
    return sale;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataListSalesForSeller(sellerId: number): Promise<MarketplaceSale[]> {
  try {
    const db = getSqliteClient();
    const rows = await db
      .select()
      .from(marketplaceSales)
      .where(eq(marketplaceSales.sellerId, sellerId))
      .orderBy(desc(marketplaceSales.createdAt))
      .limit(50);
    return rows.map(rowToSale);
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function dataSellerEarnings(sellerId: number): Promise<{
  totalSales: number;
  totalRevenueCents: number;
  totalPlatformFeeCents: number;
  pendingPayoutsCents: number;
}> {
  try {
    const db = getSqliteClient();
    // Aggregate via a single COUNT/SUM query. We use the Drizzle
    // sql`...` template for the conditional aggregate (CASE WHEN)
    // since Drizzle's typed sum/case builder is verbose for this shape.
    const result = await db
      .select({
        totalSales: sql<number>`COUNT(*)`.as('total_sales'),
        totalRevenue: sql<number>`COALESCE(SUM(${marketplaceSales.amountCents}), 0)`.as('total_revenue'),
        totalPlatform: sql<number>`COALESCE(SUM(${marketplaceSales.platformFeeCents}), 0)`.as('total_platform'),
        pendingPayouts: sql<number>`COALESCE(SUM(CASE WHEN ${marketplaceSales.status} = 'succeeded' THEN ${marketplaceSales.amountCents} - ${marketplaceSales.platformFeeCents} ELSE 0 END), 0)`.as('pending_payouts'),
      })
      .from(marketplaceSales)
      .where(
        and(
          eq(marketplaceSales.sellerId, sellerId),
          inArray(marketplaceSales.status, ['succeeded', 'pending']),
        ),
      );
    const r = result[0] ?? { totalSales: 0, totalRevenue: 0, totalPlatform: 0, pendingPayouts: 0 };
    return {
      totalSales: Number(r.totalSales),
      totalRevenueCents: Number(r.totalRevenue ?? 0),
      totalPlatformFeeCents: Number(r.totalPlatform ?? 0),
      pendingPayoutsCents: Number(r.pendingPayouts ?? 0),
    };
  } catch (err) {
    throw asRepoError(err);
  }
}

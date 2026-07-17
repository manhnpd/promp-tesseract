/**
 * Payment repository — record gateway callbacks and look up sales.
 *
 * The actual payment gateway integration (MoMo / VNPay / SePay / Stripe)
 * lives in src/lib/payment/. This repo is the persistence layer for
 * payment records (vietqr_payments, marketplace_sales).
 * ⚠️ Postgres-only (Drizzle schema.pg + getPgClient). With the default
 * SQLite dialect these throw "POSTGRES_URL is required" at runtime.
 * No callers exist in src/ today — these are scaffolds for the planned
 * v2 Supabase-Auth port. See Critical #12 in the audit.
 */

import { eq, desc } from 'drizzle-orm';
import type { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { vietqrPayments, marketplaceSales } from '@/lib/drizzle/schema.pg';
import { RepoError, asRepoError } from '@/lib/drizzle/errors';

type VietqrPayment = InferSelectModel<typeof vietqrPayments>;
type MarketplaceSale = InferSelectModel<typeof marketplaceSales>;
type NewVietqrPayment = InferInsertModel<typeof vietqrPayments>;
type NewMarketplaceSale = InferInsertModel<typeof marketplaceSales>;

/* -------------------------- VietQR -------------------------- */

export async function createVietqrPayment(
  input: NewVietqrPayment,
): Promise<VietqrPayment> {
  try {
    const db = getPgClient();
    const [row] = await db.insert(vietqrPayments).values(input).returning();
    if (!row) throw new RepoError('unknown', 'insert returned no row');
    return row;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getVietqrByOrderCode(orderCode: string): Promise<VietqrPayment | null> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(vietqrPayments)
      .where(eq(vietqrPayments.orderCode, orderCode))
      .limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function confirmVietqrPayment(
  orderCode: string,
  confirmedBy: string,
): Promise<VietqrPayment> {
  try {
    const db = getPgClient();
    const [row] = await db
      .update(vietqrPayments)
      .set({
        status: 'confirmed',
        confirmedBy,
        confirmedAt: new Date().toISOString(),
      })
      .where(eq(vietqrPayments.orderCode, orderCode))
      .returning();
    if (!row) throw new RepoError('not_found', 'no such order');
    return row;
  } catch (err) {
    throw asRepoError(err, 'not_found');
  }
}

/* -------------------------- Marketplace sales -------------------------- */

export async function createSale(input: NewMarketplaceSale): Promise<MarketplaceSale> {
  try {
    const db = getPgClient();
    const [row] = await db.insert(marketplaceSales).values(input).returning();
    if (!row) throw new RepoError('unknown', 'insert returned no row');
    return row;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getSaleById(id: bigint): Promise<MarketplaceSale | null> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(marketplaceSales)
      .where(eq(marketplaceSales.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function updateSaleStatus(
  id: bigint,
  status: 'pending' | 'succeeded' | 'refunded' | 'failed',
): Promise<MarketplaceSale> {
  try {
    const db = getPgClient();
    const [row] = await db
      .update(marketplaceSales)
      .set({ status })
      .where(eq(marketplaceSales.id, id))
      .returning();
    if (!row) throw new RepoError('not_found', 'no such sale');
    return row;
  } catch (err) {
    throw asRepoError(err, 'not_found');
  }
}

export async function listSalesByBuyer(
  buyerId: string,
  limit = 60,
): Promise<MarketplaceSale[]> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(marketplaceSales)
      .where(eq(marketplaceSales.buyerId, buyerId))
      .orderBy(desc(marketplaceSales.createdAt))
      .limit(limit);
    return rows;
  } catch (err) {
    throw asRepoError(err);
  }
}

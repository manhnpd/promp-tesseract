import { NextResponse, type NextRequest } from 'next/server';
import { dataGetSaleBySepayOrderId } from '@/lib/marketplace/queries';

export const runtime = 'nodejs';

/**
 * GET /api/payment/sepay/status/[orderId]
 *
 * Polled by the client while the buyer is on the SePay QR / checkout page.
 * Returns current sale status so the modal can update from "Đang chờ"
 * to "Thành công" / "Thất bại" once SePay's webhook fires.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const sale = await dataGetSaleBySepayOrderId((await params).orderId);
  if (!sale) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({
    status: sale.status,
    orderId: sale.sepay_order_id,
  });
}
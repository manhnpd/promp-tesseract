/**
 * GET /api/billing/invoice/[invoiceId]
 *
 * Streams the VAT invoice PDF for a single invoice. The `invoiceId` is
 * the invoice number `PT-YYYYMM-NNNN`, URL-encoded (the dashes survive
 * but `+` / `=` / spaces get safely decoded by `decodeURIComponent`).
 *
 * Authorization: owner OR admin. Anyone else gets 403. Anonymous
 * callers get 401. This mirrors the invoice-list endpoint's policy so
 * the two never disagree.
 *
 * On miss: 404 (invoice or user). On render failure: 500 (the renderer
 * is sync-fast for our single-line-item layout, so a failure here is
 * almost always an upstream bug worth surfacing). The route caches the
 * result for an hour — invoices are immutable once `issued_at` is set.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { users, invoices as invoicesTable } from '@/lib/drizzle/schema.sqlite';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ invoiceId: string }> },
) {
  const me = await dataGetUser();
  if (!me) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }

  const { invoiceId } = await ctx.params;
  let decoded: string;
  try {
    decoded = decodeURIComponent(invoiceId);
  } catch {
    return NextResponse.json(
      { error: 'invalid_invoice_id', message: 'Mã hoá đơn không hợp lệ.' },
      { status: 400 },
    );
  }
  const safeId = decoded.trim();
  if (!safeId) {
    return NextResponse.json(
      { error: 'invalid_invoice_id', message: 'Mã hoá đơn không hợp lệ.' },
      { status: 400 },
    );
  }

  await (async () => {
    // Cross-dialect readiness placeholder (was: `await db.ready()`). The
    // Drizzle client handles its own init; on SQLite this is a no-op.
  })();

  const dbClient = getSqliteClient();
  const invoiceRows = await dbClient
    .select({
      invoiceNumber: invoicesTable.invoiceNumber,
      userId: invoicesTable.userId,
      plan: invoicesTable.plan,
      amountVnd: invoicesTable.amountVnd,
      vatVnd: invoicesTable.vatVnd,
      currency: invoicesTable.currency,
      status: invoicesTable.status,
      issuedAt: invoicesTable.issuedAt,
      paidAt: invoicesTable.paidAt,
    })
    .from(invoicesTable)
    .where(eq(invoicesTable.invoiceNumber, safeId))
    .limit(1);
  const invoice = invoiceRows[0];
  if (!invoice) {
    return NextResponse.json(
      { error: 'not_found', message: 'Không tìm thấy hoá đơn.' },
      { status: 404 },
    );
  }

  const admin = await isAdminUser(me);
  const currentUserId = Number(me.id);
  if (!admin && invoice.userId !== currentUserId) {
    return NextResponse.json(
      { error: 'forbidden', message: 'Bạn không có quyền truy cập hoá đơn này.' },
      { status: 403 },
    );
  }

  const ownerRows = await dbClient
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, invoice.userId))
    .limit(1);
  const owner = ownerRows[0];
  if (!owner) {
    return NextResponse.json(
      { error: 'not_found', message: 'Không tìm thấy chủ sở hữu hoá đơn.' },
      { status: 404 },
    );
  }

  const amountVnd = Number(invoice.amountVnd ?? 0);
  const vatVnd = Number(invoice.vatVnd ?? 0);

  let pdfBytes: Uint8Array;
  try {
    // Keep pdf-lib + fontkit off the request path until authorization and
    // invoice lookups succeed. This avoids loading the renderer for 4xxs.
    const { renderInvoicePdf } = await import('@/lib/pdf');
    pdfBytes = await renderInvoicePdf({
      invoiceNumber: String(invoice.invoiceNumber ?? safeId),
      userName: owner.name,
      userEmail: owner.email,
      plan: String(invoice.plan ?? 'pro'),
      amountVnd,
      vatVnd,
      totalVnd: amountVnd + vatVnd,
      currency: String(invoice.currency ?? 'VND'),
      issuedAt: String(invoice.issuedAt ?? ''),
    });
  } catch (err) {
    console.error('[billing/invoice] renderInvoicePdf failed', err);
    return NextResponse.json(
      {
        error: 'render_failed',
        message: 'Không thể tạo PDF. Vui lòng thử lại sau.',
      },
      { status: 500 },
    );
  }

  // Buffer.from(...) coerces Uint8Array<ArrayBufferLike> (from pdf-lib)
  // into a Node Buffer, which TypeScript's BodyInit accepts without the
  // strict ArrayBuffer-bound variance that the typed lib has.
  const pdfBuffer = Buffer.from(pdfBytes);

  return new NextResponse(pdfBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="invoice-${safeId}.pdf"`,
      // Invoices are immutable once `issued_at` is set. `private` keeps
      // a shared cache (CDN, ISP) from ever serving one user's PDF to
      // another; `immutable` lets the browser skip the revalidation
      // round-trip on subsequent downloads of the same invoice.
      'Cache-Control': 'private, max-age=3600, immutable',
    },
  });
}
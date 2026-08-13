/**
 * Invoice numbering + VAT invoice rendering.
 *
 * Two responsibilities:
 *
 * 1. `generateInvoiceNumber()` — atomic, monotonic per-period counter
 *    ('PT-YYYYMM-NNNN'). Uses the `invoice_counters` table with a
 *    SELECT-then-UPDATE inside `withTransaction` so concurrent calls get
 *    sequential numbers without races.
 *
 * 2. `formatVatInvoice()` — Vietnamese VAT invoice HTML + plaintext.
 *    Shared by Agent 4 (email) and the PDF renderer (`src/lib/pdf.ts`)
 *    so the receipt copy stays consistent across channels.
 *
 * VAT is computed at 10% of the subtotal. `amount_vnd` is the price
 * before VAT; `vat_vnd` is the 10% surcharge; `total_vnd` is the sum
 * the customer actually paid.
 *
 * Bank details below are placeholders for now — Agent 4 will thread
 * the real VCB account info from env at render time.
 */

import { eq, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { invoiceCounters } from '@/lib/drizzle/schema.sqlite';

export type InvoicePlan = 'free' | 'pro' | 'team';

/** Format: 'PT-YYYYMM-NNNN'. Monotonic per UTC month. */
export async function generateInvoiceNumber(): Promise<string> {
  const now = new Date();
  const period = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const dbClient = getSqliteClient();
  return await dbClient.transaction(async (tx) => {
    const existing = await tx
      .select({ lastSeq: invoiceCounters.lastSeq })
      .from(invoiceCounters)
      .where(eq(invoiceCounters.period, period))
      .limit(1);
    const current = Number(existing[0]?.lastSeq ?? 0);
    const next = current + 1;
    // Atomic upsert: insert if no row for this period, otherwise
    // bump last_seq. The `excluded.last_seq` reference resolves
    // to the value we just tried to insert (= `next`).
    await tx
      .insert(invoiceCounters)
      .values({ period, lastSeq: next })
      .onConflictDoUpdate({
        target: invoiceCounters.period,
        set: { lastSeq: sql`excluded.last_seq` },
      });
    return `PT-${period}-${String(next).padStart(4, '0')}`;
  });
}

export interface VatInvoiceArgs {
  invoiceNumber: string;
  userName: string | null;
  userEmail: string;
  plan: InvoicePlan;
  amountVnd: number;
  vatVnd: number;
  totalVnd: number;
  currency: 'VND';
  issuedAt: string;
  /** Optional: public URL where the customer can download the invoice PDF. */
  invoiceUrl?: string;
}

export interface VatInvoiceOutput {
  subject: string;
  html: string;
  text: string;
}

const PLAN_LABEL: Record<InvoicePlan, string> = {
  free: 'Gói Free',
  pro: 'Gói Pro',
  team: 'Gói Team',
};

const vndFormatter = new Intl.NumberFormat('vi-VN');

function formatVnd(n: number): string {
  return `${vndFormatter.format(n)} ₫`;
}

function formatIssuedAt(iso: string): string {
  // Stored as 'YYYY-MM-DD HH:MM:SS' (UTC) — render as Vietnamese DMY.
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?/);
  if (!m) return iso;
  const [, y, mo, d, hh, mm] = m;
  const date = `${d}/${mo}/${y}`;
  if (!hh) return date;
  return `${date} ${hh}:${mm}`;
}

function lineLabel(plan: InvoicePlan, issuedAt: string): string {
  // Surface the calendar month + year on the line item so the receipt
  // ties back to the billing cycle that produced it.
  const m = issuedAt.match(/^(\d{4})-(\d{2})/);
  const monthLabel = m ? `${Number(m[2])}/${m[1]}` : '';
  const base = `Gói ${plan.toUpperCase()} — thanh toán tháng ${monthLabel}`.trim();
  return base.replace(/\s+/g, ' ');
}

/**
 * Render the receipt as Vietnamese VAT invoice (HTML + plaintext). Used
 * by both email and PDF renderers so the two channels carry identical
 * copy. Bank details are intentionally a placeholder — Agent 4 fills
 * in the live VCB info from env when this is wired into the email.
 */
export function formatVatInvoice(args: VatInvoiceArgs): VatInvoiceOutput {
  const {
    invoiceNumber,
    userName,
    userEmail,
    plan,
    amountVnd,
    vatVnd,
    totalVnd,
    issuedAt,
    invoiceUrl,
  } = args;

  const billName = userName?.trim() || userEmail;
  const issuedLabel = formatIssuedAt(issuedAt);
  const planLabel = PLAN_LABEL[plan];
  const description = lineLabel(plan, issuedAt);

  const subject = `Hoá đơn VAT ${invoiceNumber} — PrompTesseract`;

  // Bank placeholder until Agent 4 swaps in the live VCB info.
  const bankLine = 'VCB · 0123456789 · CONG TY CP CONG NGHE PROMPTTESSERACT';

  const html = `<!doctype html>
<html lang="vi">
  <head><meta charset="utf-8" /><title>Hoá đơn VAT ${invoiceNumber}</title></head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1f2937; max-width: 640px; margin: 0 auto; padding: 24px;">
    <header style="border-bottom: 2px solid #7c3aed; padding-bottom: 16px; margin-bottom: 24px;">
      <div style="font-size: 20px; font-weight: 700; color: #7c3aed;">PrompTesseract</div>
      <div style="font-size: 14px; color: #6b7280;">Hoá đơn giá trị gia tăng (VAT)</div>
    </header>

    <section style="margin-bottom: 24px;">
      <table style="width: 100%; font-size: 14px;">
        <tr>
          <td style="color: #6b7280; padding: 4px 0;">Số hoá đơn</td>
          <td style="text-align: right; font-weight: 600;">${escapeHtml(invoiceNumber)}</td>
        </tr>
        <tr>
          <td style="color: #6b7280; padding: 4px 0;">Ngày phát hành</td>
          <td style="text-align: right;">${escapeHtml(issuedLabel)}</td>
        </tr>
        <tr>
          <td style="color: #6b7280; padding: 4px 0;">Đơn vị bán</td>
          <td style="text-align: right;">Công ty CP Công nghệ PrompTesseract</td>
        </tr>
      </table>
    </section>

    <section style="margin-bottom: 24px;">
      <div style="font-size: 12px; text-transform: uppercase; color: #6b7280; letter-spacing: 0.05em; margin-bottom: 6px;">Người mua</div>
      <div style="font-weight: 600;">${escapeHtml(billName)}</div>
      <div style="color: #6b7280; font-size: 14px;">${escapeHtml(userEmail)}</div>
    </section>

    <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 24px;">
      <thead>
        <tr style="background: #f9fafb;">
          <th style="text-align: left; padding: 10px 8px; border-bottom: 1px solid #e5e7eb;">Hạng mục</th>
          <th style="text-align: right; padding: 10px 8px; border-bottom: 1px solid #e5e7eb;">Thành tiền</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="padding: 10px 8px; border-bottom: 1px solid #f3f4f6;">
            <div style="font-weight: 600;">${escapeHtml(planLabel)}</div>
            <div style="color: #6b7280; font-size: 12px;">${escapeHtml(description)}</div>
          </td>
          <td style="padding: 10px 8px; text-align: right; border-bottom: 1px solid #f3f4f6;">${formatVnd(amountVnd)}</td>
        </tr>
        <tr>
          <td style="padding: 10px 8px; color: #6b7280;">VAT (10%)</td>
          <td style="padding: 10px 8px; text-align: right; color: #6b7280;">${formatVnd(vatVnd)}</td>
        </tr>
        <tr>
          <td style="padding: 10px 8px; font-weight: 700; border-top: 2px solid #1f2937;">Tổng cộng</td>
          <td style="padding: 10px 8px; text-align: right; font-weight: 700; border-top: 2px solid #1f2937;">${formatVnd(totalVnd)}</td>
        </tr>
      </tbody>
    </table>

    <section style="background: #f9fafb; padding: 16px; border-radius: 8px; margin-bottom: 24px; font-size: 13px; color: #4b5563;">
      <div style="font-weight: 600; margin-bottom: 4px;">Thông tin chuyển khoản</div>
      <div>${escapeHtml(bankLine)}</div>
      <div style="margin-top: 6px;">Nội dung: <code style="background: #fff; padding: 2px 6px; border-radius: 4px;">${escapeHtml(invoiceNumber)}</code></div>
    </section>

    ${
      invoiceUrl
        ? `<p style="font-size: 14px;">Tải hoá đơn PDF: <a href="${escapeAttr(invoiceUrl)}" style="color: #7c3aed;">${escapeHtml(invoiceUrl)}</a></p>`
        : ''
    }

    <footer style="margin-top: 32px; padding-top: 16px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #9ca3af; text-align: center;">
      Cảm ơn quý khách đã sử dụng PrompTesseract!
    </footer>
  </body>
</html>`;

  const text = [
    `HOÁ ĐƠN VAT — PROMPTTESSERACT`,
    ``,
    `Số hoá đơn : ${invoiceNumber}`,
    `Ngày phát hành: ${issuedLabel}`,
    `Đơn vị bán  : Công ty CP Công nghệ PrompTesseract`,
    ``,
    `NGƯỜI MUA`,
    `  Họ tên    : ${billName}`,
    `  Email     : ${userEmail}`,
    ``,
    `CHI TIẾT`,
    `  ${planLabel} — ${description}`,
    `  Thành tiền : ${formatVnd(amountVnd)}`,
    `  VAT (10%)  : ${formatVnd(vatVnd)}`,
    `  Tổng cộng  : ${formatVnd(totalVnd)}`,
    ``,
    `THÔNG TIN CHUYỂN KHOẢN`,
    `  ${bankLine}`,
    `  Nội dung   : ${invoiceNumber}`,
    invoiceUrl ? `` : '',
    invoiceUrl ? `Tải hoá đơn PDF: ${invoiceUrl}` : '',
    ``,
    `Cảm ơn quý khách đã sử dụng PrompTesseract!`,
  ]
    .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''))
    .join('\n');

  return { subject, html, text };
}

/* --------------------------------------------------------------------- */
/*  HTML-escape helpers — never trust userName / userEmail / invoiceUrl  */
/* --------------------------------------------------------------------- */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s);
}
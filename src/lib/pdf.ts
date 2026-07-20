/**
 * PDF invoice renderer.
 *
 * Thin wrapper around `pdf-lib` that turns the same VatInvoiceArgs used
 * by `src/lib/invoice.ts` into a one-page A4 PDF. The PDF mirrors the
 * HTML copy so customers see consistent branding whether they download
 * the PDF, read the email body, or hit the JSON API.
 *
 * Returns `Uint8Array` — route handlers should stream it back with
 * `Content-Type: application/pdf` and `Content-Disposition: inline;
 * filename="<invoiceNumber>.pdf"`.
 */

import fontkit from '@pdf-lib/fontkit';
import { readFile } from 'node:fs/promises';
import { PDFDocument, rgb } from 'pdf-lib';

export interface InvoicePdfArgs {
  invoiceNumber: string;
  userName: string | null;
  userEmail: string;
  plan: string;
  amountVnd: number;
  vatVnd: number;
  totalVnd: number;
  currency: string;
  issuedAt: string;
}

const A4_WIDTH = 595; // points (72 dpi)
const A4_HEIGHT = 842;
const MARGIN_X = 48;
const MARGIN_TOP = 56;
const MARGIN_BOTTOM = 64;
const LINE_HEIGHT = 18;

const vndFormatter = new Intl.NumberFormat('vi-VN');

let notoFontBytesPromise: Promise<readonly [Uint8Array, Uint8Array]> | null = null;

/** Load the bundled fonts once per server process; no network dependency. */
function loadNotoFontBytes(): Promise<readonly [Uint8Array, Uint8Array]> {
  notoFontBytesPromise ??= Promise.all([
    readFile(new URL('./pdf-fonts/NotoSans-Regular.ttf', import.meta.url)),
    readFile(new URL('./pdf-fonts/NotoSans-Bold.ttf', import.meta.url)),
  ]);
  return notoFontBytesPromise;
}

function formatVnd(n: number): string {
  return `${vndFormatter.format(n)} ₫`;
}

function formatIssuedAt(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?/);
  if (!m) return iso;
  const [, y, mo, d, hh, mm] = m;
  const date = `${d}/${mo}/${y}`;
  return hh ? `${date} ${hh}:${mm}` : date;
}

function lineLabel(plan: string, issuedAt: string): string {
  const m = issuedAt.match(/^(\d{4})-(\d{2})/);
  const monthLabel = m ? `${Number(m[2])}/${m[1]}` : '';
  return `Gói ${plan.toUpperCase()} — thanh toán tháng ${monthLabel}`.replace(/\s+/g, ' ').trim();
}

/**
 * Render the VAT invoice as a PDF document and return its bytes.
 *
 * Layout:
 *   - Purple header band with PrompTesseract wordmark
 *   - Meta block (invoice number + date) on the right
 *   - Bill-to block (name + email)
 *   - Items table (single line item + VAT 10% line + total)
 *   - Bank details footer
 *   - "Cảm ơn quý khách!" tagline
 */
export async function renderInvoicePdf(args: InvoicePdfArgs): Promise<Uint8Array> {
  const {
    invoiceNumber,
    userName,
    userEmail,
    plan,
    amountVnd,
    vatVnd,
    totalVnd,
    issuedAt,
  } = args;

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Invoice ${invoiceNumber}`);
  pdf.setProducer('PrompTesseract');

  const page = pdf.addPage([A4_WIDTH, A4_HEIGHT]);
  const [regularFontBytes, boldFontBytes] = await loadNotoFontBytes();
  const font = await pdf.embedFont(regularFontBytes, { subset: true });
  const bold = await pdf.embedFont(boldFontBytes, { subset: true });

  const purple = rgb(0.486, 0.227, 0.929); // ~ #7c3aed
  const slate = rgb(0.12, 0.16, 0.22);
  const muted = rgb(0.42, 0.45, 0.5);
  const border = rgb(0.9, 0.92, 0.94);

  // ----- Header band -----
  page.drawRectangle({
    x: 0,
    y: A4_HEIGHT - 8,
    width: A4_WIDTH,
    height: 8,
    color: purple,
  });

  let y = A4_HEIGHT - MARGIN_TOP;

  page.drawText('PrompTesseract', {
    x: MARGIN_X,
    y,
    size: 22,
    font: bold,
    color: purple,
  });
  page.drawText('HOÁ ĐƠN GIÁ TRỊ GIA TĂNG (VAT)', {
    x: MARGIN_X,
    y: y - 18,
    size: 9,
    font,
    color: muted,
  });

  // Right-aligned meta
  const issuedLabel = formatIssuedAt(issuedAt);
  const rightX = A4_WIDTH - MARGIN_X;
  page.drawText('Số hoá đơn', {
    x: rightX - bold.widthOfTextAtSize(invoiceNumber, 11),
    y,
    size: 9,
    font,
    color: muted,
  });
  page.drawText(invoiceNumber, {
    x: rightX - bold.widthOfTextAtSize(invoiceNumber, 11),
    y: y - 14,
    size: 11,
    font: bold,
    color: slate,
  });
  page.drawText(issuedLabel, {
    x: rightX - font.widthOfTextAtSize(issuedLabel, 10),
    y: y - 30,
    size: 10,
    font,
    color: slate,
  });

  y -= 64;
  // Divider under header
  page.drawLine({
    start: { x: MARGIN_X, y },
    end: { x: A4_WIDTH - MARGIN_X, y },
    thickness: 1,
    color: border,
  });

  // ----- Bill-to -----
  y -= 28;
  page.drawText('NGƯỜI MUA', {
    x: MARGIN_X,
    y,
    size: 9,
    font: bold,
    color: muted,
  });
  y -= LINE_HEIGHT;
  const billName = userName?.trim() || userEmail;
  page.drawText(billName, {
    x: MARGIN_X,
    y,
    size: 12,
    font: bold,
    color: slate,
  });
  y -= LINE_HEIGHT - 4;
  page.drawText(userEmail, {
    x: MARGIN_X,
    y,
    size: 10,
    font,
    color: muted,
  });

  // ----- Items table -----
  y -= 36;
  const tableX = MARGIN_X;
  const tableW = A4_WIDTH - MARGIN_X * 2;
  const descX = tableX;
  const amountRight = tableX + tableW;

  // Header row background
  page.drawRectangle({
    x: tableX,
    y: y - 4,
    width: tableW,
    height: LINE_HEIGHT + 4,
    color: rgb(0.97, 0.98, 0.98),
  });
  page.drawText('HẠNG MỤC', {
    x: descX + 8,
    y: y + 4,
    size: 9,
    font: bold,
    color: muted,
  });
  const amountHeader = 'THÀNH TIỀN';
  page.drawText(amountHeader, {
    x: amountRight - bold.widthOfTextAtSize(amountHeader, 9),
    y: y + 4,
    size: 9,
    font: bold,
    color: muted,
  });
  y -= LINE_HEIGHT + 8;

  // Line item
  const description = lineLabel(plan, issuedAt);
  page.drawText(`Gói ${plan.toUpperCase()}`, {
    x: descX + 8,
    y,
    size: 11,
    font: bold,
    color: slate,
  });
  const desc2 = description.replace(/^Gói \w+\s+—\s+/, '');
  page.drawText(desc2, {
    x: descX + 8,
    y: y - 14,
    size: 9,
    font,
    color: muted,
  });
  const amountText = formatVnd(amountVnd);
  page.drawText(amountText, {
    x: amountRight - font.widthOfTextAtSize(amountText, 11),
    y,
    size: 11,
    font,
    color: slate,
  });

  y -= 36;
  page.drawLine({
    start: { x: tableX, y: y + 8 },
    end: { x: amountRight, y: y + 8 },
    thickness: 0.5,
    color: border,
  });

  // VAT line
  const vatLabel = 'VAT (10%)';
  const vatText = formatVnd(vatVnd);
  page.drawText(vatLabel, {
    x: descX + 8,
    y,
    size: 10,
    font,
    color: muted,
  });
  page.drawText(vatText, {
    x: amountRight - font.widthOfTextAtSize(vatText, 10),
    y,
    size: 10,
    font,
    color: muted,
  });
  y -= LINE_HEIGHT + 4;

  // Total — bold with thicker top border
  page.drawLine({
    start: { x: tableX, y: y + 8 },
    end: { x: amountRight, y: y + 8 },
    thickness: 1.2,
    color: slate,
  });
  const totalLabel = 'TỔNG CỘNG';
  const totalText = formatVnd(totalVnd);
  page.drawText(totalLabel, {
    x: descX + 8,
    y: y - 4,
    size: 12,
    font: bold,
    color: slate,
  });
  page.drawText(totalText, {
    x: amountRight - bold.widthOfTextAtSize(totalText, 12),
    y: y - 4,
    size: 12,
    font: bold,
    color: slate,
  });

  // ----- Bank details -----
  y -= 48;
  page.drawRectangle({
    x: tableX,
    y: y - 36,
    width: tableW,
    height: 56,
    color: rgb(0.97, 0.98, 0.98),
    borderColor: border,
    borderWidth: 0.5,
  });
  page.drawText('THÔNG TIN CHUYỂN KHOẢN', {
    x: tableX + 12,
    y: y + 4,
    size: 9,
    font: bold,
    color: muted,
  });
  page.drawText('VCB · 0123456789 · CONG TY CP CONG NGHE PROMPTTESSERACT', {
    x: tableX + 12,
    y: y - 12,
    size: 10,
    font,
    color: slate,
  });
  page.drawText(`Nội dung: ${invoiceNumber}`, {
    x: tableX + 12,
    y: y - 26,
    size: 10,
    font,
    color: slate,
  });

  // ----- Footer -----
  const footerY = MARGIN_BOTTOM;
  page.drawLine({
    start: { x: MARGIN_X, y: footerY + 18 },
    end: { x: A4_WIDTH - MARGIN_X, y: footerY + 18 },
    thickness: 0.5,
    color: border,
  });
  const tagline = 'Cảm ơn quý khách đã sử dụng PrompTesseract!';
  page.drawText(tagline, {
    x: (A4_WIDTH - font.widthOfTextAtSize(tagline, 10)) / 2,
    y: footerY,
    size: 10,
    font,
    color: muted,
  });

  return await pdf.save();
}
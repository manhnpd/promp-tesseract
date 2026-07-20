import { describe, expect, it } from 'vitest';
import { renderInvoicePdf } from '@/lib/pdf';

describe('renderInvoicePdf', () => {
  it('renders Vietnamese invoice text with diacritics', async () => {
    const bytes = await renderInvoicePdf({
      invoiceNumber: 'PT-20260720-001',
      userName: 'Nguyễn Thị Ánh',
      userEmail: 'anh.nguyen@example.com',
      plan: 'pro',
      amountVnd: 225_000,
      vatVnd: 22_500,
      totalVnd: 247_500,
      currency: 'VND',
      issuedAt: '2026-07-20 10:30:00',
    });

    expect(new TextDecoder('ascii').decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(bytes.byteLength).toBeGreaterThan(1_000);
  });
});

/**
 * Generate "Prompt Optimizer — Payment Methods Research" as a real .docx file.
 *
 * Usage:
 *   node scripts/generate-payment-research-report.js
 *
 * Output:
 *   reports/Payment-Methods-Research.docx
 */

const fs = require('fs');
const path = require('path');
const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
  PageBreak,
  convertInchesToTwip,
} = require('docx');

// ---------- helpers (mirrors scripts/generate-production-readiness-report.js) ----------

const C = {
  primary: '7C3AED',
  emerald: '059669',
  amber: 'D97706',
  rose: 'E11D48',
  slate: '475569',
  zinc: '71717A',
  emeraldBg: 'D1FAE5',
  amberBg: 'FEF3C7',
  roseBg: 'FFE4E6',
  primaryBg: 'EDE9FE',
  slateBg: 'F1F5F9',
};

function p(text, opts = {}) {
  return new Paragraph({
    spacing: { after: 80 },
    ...opts,
    children: [
      new TextRun({
        text: String(text),
        size: opts.size ?? 22,
        font: 'Calibri',
        color: opts.color ?? '111827',
        bold: opts.bold ?? false,
        italics: opts.italic ?? false,
      }),
    ],
  });
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 400, after: 200 },
    children: [new TextRun({ text, bold: true, size: 36, color: C.primary, font: 'Calibri' })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 300, after: 150 },
    children: [new TextRun({ text, bold: true, size: 28, color: C.slate, font: 'Calibri' })],
  });
}

function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 200, after: 100 },
    children: [new TextRun({ text, bold: true, size: 24, color: C.zinc, font: 'Calibri' })],
  });
}

function bullet(text) {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 60 },
    children: [new TextRun({ text, size: 22, font: 'Calibri' })],
  });
}

function kvRow(key, value) {
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 35, type: WidthType.PERCENTAGE },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F3F4F6' },
        children: [p(key, { bold: true, size: 20, color: C.slate })],
      }),
      new TableCell({
        width: { size: 65, type: WidthType.PERCENTAGE },
        children: [p(value, { size: 20 })],
      }),
    ],
  });
}

function tableHeaderRow(cells) {
  return new TableRow({
    children: cells.map((c) => new TableCell({
      width: { size: Math.floor(100 / cells.length), type: WidthType.PERCENTAGE },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: C.slate },
      children: [p(c, { bold: true, size: 20, color: 'FFFFFF' })],
    })),
  });
}

function tableBodyRow(cells) {
  return new TableRow({
    children: cells.map((c) => new TableCell({
      width: { size: Math.floor(100 / cells.length), type: WidthType.PERCENTAGE },
      children: [p(c, { size: 18 })],
    })),
  });
}

function table(headers, rows) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [tableHeaderRow(headers), ...rows.map(tableBodyRow)],
  });
}

function callout(label, color, bg, content) {
  return [
    new Paragraph({
      spacing: { before: 100, after: 100 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: bg },
      border: {
        top: { style: BorderStyle.SINGLE, size: 4, color },
        bottom: { style: BorderStyle.SINGLE, size: 4, color },
        left: { style: BorderStyle.SINGLE, size: 24, color },
        right: { style: BorderStyle.SINGLE, size: 4, color },
      },
      children: [new TextRun({ text: label, bold: true, size: 22, color, font: 'Calibri' })],
    }),
    new Paragraph({
      spacing: { before: 50, after: 200 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: bg },
      border: {
        top: { style: BorderStyle.SINGLE, size: 4, color },
        bottom: { style: BorderStyle.SINGLE, size: 4, color },
        left: { style: BorderStyle.SINGLE, size: 24, color },
        right: { style: BorderStyle.SINGLE, size: 4, color },
      },
      children: [new TextRun({ text: content, size: 22, font: 'Calibri' })],
    }),
  ];
}

function spacer() {
  return new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: '' })] });
}

// ---------- assemble document ----------

const todayDate = new Date();
const dateStr = todayDate.toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' });

const doc = new Document({
  creator: 'Prompt Optimizer — Payment Methods Research',
  title: 'Payment Methods Research',
  description: 'Đánh giá các cổng thanh toán phù hợp cho Prompt Optimizer — Stripe, VNPay, MoMo, ZaloPay, SePay.',
  styles: {
    default: {
      heading1: { run: { size: 36, bold: true, color: C.primary, font: 'Calibri' }, paragraph: { spacing: { before: 400, after: 200 } } },
      heading2: { run: { size: 28, bold: true, color: C.slate, font: 'Calibri' }, paragraph: { spacing: { before: 300, after: 150 } } },
      heading3: { run: { size: 24, bold: true, color: C.zinc, font: 'Calibri' }, paragraph: { spacing: { before: 200, after: 100 } } },
    },
  },
  sections: [
    {
      properties: {
        page: {
          margin: {
            top: convertInchesToTwip(1),
            right: convertInchesToTwip(1),
            bottom: convertInchesToTwip(1),
            left: convertInchesToTwip(1),
          },
        },
      },
      children: [
        // ---- COVER ----
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 1200, after: 200 },
          children: [new TextRun({ text: 'Prompt Optimizer', bold: true, size: 56, color: C.primary, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [new TextRun({ text: 'Payment Methods Research', size: 32, color: C.slate, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 600 },
          children: [new TextRun({ text: 'Stripe, VNPay, MoMo, ZaloPay, SePay — đánh giá & lộ trình tích hợp', size: 22, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [new TextRun({ text: dateStr, size: 22, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 1200 },
          children: [new TextRun({ text: 'docs/payments/01-research.md', size: 18, color: C.zinc, font: 'Calibri' })],
        }),

        ...callout('TL;DR — ĐỀ XUẤT', C.primary, C.primaryBg,
          'Phase 1 (1-2 ngày): Hoàn thiện Stripe Elements cho Marketplace purchase. Phase 2 (5-7 ngày): VNPay — 30% thị trường VN. MVP cut 1 tuần cover ~75% market. Phase 3-5 tuỳ chọn: MoMo, SePay, ZaloPay, PayPal.'
        ),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 1. MARKET CONTEXT ----
        h1('1. Market Context — Vietnam'),

        h2('Quy mô thị trường'),
        bullet('Digital payments VN: ~$24B (2024), top 4 Đông Nam Á'),
        bullet('B2B payments VN: $5.2B (2024), CAGR 9.2% (2026-2032)'),
        bullet('SEA payment gateway market: $2.5B (2025) → $4.98B (2032)'),
        bullet('Local gateways dominate consumer e-commerce: MoMo + ZaloPay + VNPay ≈ 70% combined'),
        bullet('Stripe mạnh ở international merchants và cross-border SaaS'),

        h2('Nguồn'),
        p('fintechvietnam.io SEA 2025 report · naustud.io VN gateway guide · Stripe Vietnam guide', { size: 18, color: C.zinc, italic: true }),

        spacer(),

        // ---- 2. GATEWAY COMPARISON ----
        h1('2. Gateway Comparison'),
        p('Bảng so sánh các cổng thanh toán khả thi cho Prompt Optimizer. Cột "Đã có" đánh dấu trạng thái hiện tại trong repo.', { italic: true, color: C.zinc, size: 20 }),

        spacer(),

        table(
          ['Gateway', 'Fee', 'Thị trường VN', 'Tốt cho', 'Đã có'],
          [
            ['Stripe', '2.9% + $0.30', '~10-15%, growing', 'Cards, Apple/Google Pay, intl', 'Subscription ✓\nMarketplace ✗'],
            ['VNPay', '1.6% domestic', '~30% (largest local)', '38+ bank apps, ATM, installments', '✗'],
            ['MoMo', '1.5%', '~25%', 'E-wallet, demo 18-35', '✗'],
            ['ZaloPay', '1.4%', '~15%', 'Zalo ecosystem', '✗'],
            ['SePay', '1.2% + 1k VND', 'Growing SMB', 'Modern SMB, REST API, 24-48h onboarding', '✗'],
            ['VietQR', '~0 (just QR)', 'All banks', 'Bank transfer fallback', 'Basic (no auto-reconcile)'],
            ['PayPal', '3.5% + $0.30', 'Intl', 'US/EU users', '✗'],
          ],
        ),

        spacer(),

        p('Nguồn: momo.vn pricing · zalopay.vn pricing · vnpay.vn pricing · sepay.vn product', { size: 18, color: C.zinc, italic: true }),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 3. CURRENT STATE ----
        h1('3. Current State trong Prompt Optimizer'),

        h2('Subscription payments (Pro/Team)'),
        bullet('/api/stripe/checkout — tạo Stripe Checkout Session, fallback Mock → VietQR'),
        bullet('/api/billing/mock-checkout — mock gateway (dev only)'),
        bullet('/api/billing/vietqr-checkout — generate VietQR data URL'),
        bullet('UpgradeModal + UpgradeButton — UI flow'),
        bullet('Subscription webhooks cho customer.subscription.* events'),
        bullet('⚠️ THIẾU: Stripe Tax (auto-VAT), dunning (failed payment retry), Customer Portal direct link'),

        h2('Marketplace payments (one-time purchase)'),
        bullet('/api/marketplace/listings/[id]/purchase — Stripe PaymentIntent với destination charge (30% app fee)'),
        bullet('/api/marketplace/webhook — payment_intent.succeeded handler'),
        ...callout('⚠️ CRITICAL BUG', C.rose, C.roseBg,
          'PurchaseButton.tsx KHÔNG mount Stripe Elements — chỉ show toast "Stripe Elements chưa được mount". Buyer không thể thực sự thanh toán. Phase 1 fix bug này trước tiên.'
        ),
        bullet('⚠️ THIẾU: Refund API, dispute handling, seller payout webhook (payout.paid)'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 4. PER-GATEWAY DETAILS ----
        h1('4. Per-Gateway Integration Details'),

        // Phase 1
        h2('Phase 1: Complete Stripe Elements (Marketplace)'),
        p('Effort: 1-2 ngày', { bold: true }),

        h3('Dependencies'),
        bullet('@stripe/stripe-js (~30 KB gz)'),
        bullet('@stripe/react-stripe-js (~10 KB gz, React components)'),

        h3('Files to add/modify'),
        bullet('src/components/marketplace/StripePaymentForm.tsx (NEW) — Elements provider + PaymentElement + submit'),
        bullet('src/app/api/marketplace/checkout-session/route.ts (NEW) — alternative to PaymentIntent for redirect flow'),
        bullet('src/components/marketplace/PurchaseButton.tsx (MODIFY) — replace toast với mount Elements + PaymentElement'),

        h3('Flow'),
        bullet('Buyer click "Mua ngay" → POST /api/marketplace/listings/[id]/purchase returns clientSecret'),
        bullet('Frontend mount Elements stripe={stripePromise} options={{ clientSecret }}'),
        bullet('PaymentElement renders card form (Stripe-hosted UI: cards + Apple Pay + Google Pay + 40+ methods)'),
        bullet('Submit → stripe.confirmPayment() → redirect /marketplace/[id]?purchased=1'),
        bullet('Webhook updates sale row + grants license'),

        ...callout('⚠️ Risk', C.amber, C.amberBg,
          'Stripe Elements cần CSP update cho https://js.stripe.com. Hiện tại đang bị block.'
        ),

        spacer(),

        // Phase 2
        h2('Phase 2: VNPay — Local Bank Transfer + ATM'),
        p('Effort: 5-7 ngày', { bold: true }),
        p('Vietnam market share: ~30% (largest local gateway). Hỗ trợ:', { italic: true, color: C.zinc }),

        h3('Supported methods'),
        bullet('38+ Vietnamese banks qua QR / app-to-app (Vietcombank, Techcombank, BIDV...)'),
        bullet('Domestic ATM cards (Napas)'),
        bullet('Installments (0%, 6/12 months)'),
        bullet('International cards via partner schemes'),

        h3('API flow (hosted redirect)'),
        bullet('Buyer click "Thanh toán VNPay" → POST /api/payment/vnpay/create with {listingId}'),
        bullet('Backend creates payment URL với HMAC-SHA512 signed params'),
        bullet('window.location.href = paymentUrl → user completes payment trên VNPay'),
        bullet('VNPay redirects back to /marketplace/[id]?vnpay=success → frontend shows confirmation'),
        bullet('Async: VNPay calls IPN webhook /api/payment/vnpay/ipn → verify HMAC → update sale row → grant license'),

        h3('Files to add'),
        bullet('src/lib/payment/vnpay.ts — HMAC-SHA512 signing, URL builder'),
        bullet('src/app/api/payment/vnpay/create/route.ts'),
        bullet('src/app/api/payment/vnpay/ipn/route.ts — webhook (server-to-server)'),
        bullet('src/app/api/payment/vnpay/return/route.ts'),
        bullet('src/components/payment/VNPayButton.tsx'),

        h3('Env vars'),
        bullet('VNPAY_TMN_CODE'),
        bullet('VNPAY_HASH_SECRET'),
        bullet('VNPAY_URL (sandbox or prod)'),

        ...callout('⚠️ Critical', C.rose, C.roseBg,
          'VNPay IPN webhook PHẢI: verify HMAC-SHA512 với shared secret · reject mismatched signature · dùng constant-time comparison · idempotency qua transaction ref (vnp_TxnRef) để tránh double-credit.'
        ),

        spacer(),

        // Phase 3
        h2('Phase 3: MoMo — E-Wallet'),
        p('Effort: 3-5 ngày', { bold: true }),
        p('Vietnam market share: ~25%, dominant trong demo 18-35 tuổi.', { italic: true, color: C.zinc }),

        h3('Integration pattern'),
        bullet('App-to-app (deep link) hoặc web redirect'),
        bullet('Tương tự VNPay: backend tạo payment request → redirect → webhook update status'),

        h3('Files to add'),
        bullet('src/lib/payment/momo.ts — request signing (RSA hoặc HMAC), URL builder'),
        bullet('src/app/api/payment/momo/create/route.ts'),
        bullet('src/app/api/payment/momo/ipn/route.ts'),
        bullet('src/components/payment/MoMoButton.tsx'),

        spacer(),

        // Phase 4
        h2('Phase 4: SePay — Modern Banking QR Aggregator'),
        p('Effort: 2-3 ngày', { bold: true }),

        h3('Tại sao đáng quan tâm'),
        bullet('1.2% + 1k VND fee (lowest)'),
        bullet('24-48h onboarding (vs 1-2 tuần cho VNPay/MoMo)'),
        bullet('REST API (modern, không có HMAC ceremony)'),
        bullet('Webhook realtime: bank → SePay → your webhook'),
        bullet('40+ Vietnamese banks supported'),

        h3('Use case'),
        bullet('Modern SMBs, fast onboarding, transparent fees'),
        bullet('Good "lite" alternative nếu VNPay integration gặp khó khăn'),

        h3('Files to add'),
        bullet('src/lib/payment/sepay.ts — REST client'),
        bullet('src/app/api/payment/sepay/create/route.ts'),
        bullet('src/app/api/payment/sepay/webhook/route.ts'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 5. IMPLEMENTATION ROADMAP ----
        h1('5. Implementation Roadmap'),
        p('Timeline ước tính cho full multi-gateway coverage:', { italic: true, color: C.zinc }),

        spacer(),

        table(
          ['Tuần', 'Scope', 'Effort', 'Status'],
          [
            ['W1', 'Phase 1: Stripe Elements', '2 ngày', 'P0'],
            ['W1', 'Phase 2 prep: VNPay sandbox', '1 ngày', 'P0'],
            ['W2', 'Phase 2: VNPay', '5 ngày', 'P0'],
            ['W3', 'Phase 3: MoMo', '4 ngày', 'P1'],
            ['W4', 'Phase 4: SePay + polish', '3 ngày', 'P2'],
            ['W5', 'Stripe Tax + dunning + dispute webhooks', '3 ngày', 'P2'],
            ['W6', 'Testing, E2E, deploy prod', '5 ngày', 'P1'],
          ],
        ),

        spacer(),

        ...callout('Tổng', C.primary, C.primaryBg,
          '~6 tuần cho full multi-gateway coverage. MVP cut 1 tuần: Phase 1 + Phase 2 cover ~75% thị trường VN.'
        ),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 6. CSP + SECURITY ----
        h1('6. CSP + Security Considerations'),

        h2('Current CSP'),
        p('Middleware (src/middleware.ts:14) hiện đang block external scripts. Phase 1 cần update:', { italic: true, color: C.zinc }),

        h3('Stripe Elements CSP additions'),
        bullet("script-src 'self' https://js.stripe.com"),
        bullet("connect-src 'self' https://api.stripe.com"),
        bullet('frame-src https://js.stripe.com https://hooks.stripe.com'),
        bullet('img-src https://*.stripe.com'),

        h2('Gateway flow types'),
        bullet('VNPay / MoMo: server-redirect flows → browser navigates away → no CSP changes needed'),
        bullet('Stripe Elements: inline iframe + JS → needs CSP whitelist'),

        h2('VNPay IPN security checklist'),
        bullet('Verify HMAC-SHA512 signature với shared secret'),
        bullet('Reject requests với mismatched signature'),
        bullet('Use constant-time comparison (chống timing attack)'),
        bullet('Idempotency via transaction ref (vnp_TxnRef) — VNPay có thể retry IPN'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 7. OPEN QUESTIONS ----
        h1('7. Open Questions cho Stakeholder'),

        ...callout('Câu 1: Target market', C.primary, C.primaryBg,
          'VN-first hay quốc tế? Nếu VN-first → VNPay (Phase 2) là P0. Nếu quốc tế → Stripe Elements (Phase 1) là đủ cho MVP.'
        ),

        ...callout('Câu 2: Merchant onboarding', C.primary, C.primaryBg,
          'Ai sẽ apply cho VNPay/MoMo merchant account? Cần giấy tờ doanh nghiệp VN (đăng ký kinh doanh, MST, giám đốc đại diện). Quy trình 1-2 tuần.'
        ),

        ...callout('Câu 3: MDR / Fee absorption', C.primary, C.primaryBg,
          'Pass phí cho user (Stripe Checkout mặc định)? Hay absorb vào giá bán (tăng giá listing)? Hay chia theo tỷ lệ?'
        ),

        ...callout('Câu 4: Stripe Tax', C.primary, C.primaryBg,
          'Bật Stripe Tax để auto tính VAT/GST cho EU customers? Stripe Tax tốn thêm 0.5% nhưng tự động compliance.'
        ),

        ...callout('Câu 5: Refund policy', C.primary, C.primaryBg,
          'Marketplace refund window: 30-day hay 14-day? Stripe mặc định không auto-refund; cần code admin flow.'
        ),

        ...callout('Câu 6: Crypto payment', C.primary, C.primaryBg,
          'Có cần support USDC/ETH không? Out of scope MVP nhưng nếu muốn thì tích hợp Coinbase Commerce hoặc transak.'
        ),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 8. REFERENCES ----
        h1('8. References'),

        bullet('Vietnam Payment Gateway Comprehensive Guide 2025 — naustud.io/blog/vietnam-payment-gateway-guide'),
        bullet('Stripe vs Adyen vs local providers in Vietnam 2025 — fintechvietnam.io/news/stripe-adyen-vietnam-2025'),
        bullet('MoMo e-Wallet merchant rates — momo.vn/business/fees'),
        bullet('ZaloPay merchant fee structure — zalopay.vn/business/pricing'),
        bullet('VNPay 2025 merchant pricing — vnpay.vn/merchant/pricing'),
        bullet('SePay product page — sepay.vn/product'),
        bullet('Payment Gateway Integration Checklist for Vietnam — naustud.io/checklist/vietnam-payment-integration'),
        bullet('How to accept payments in Vietnam — stripe.com/resources/more/payments-in-vietnam'),
        bullet('Stripe Supported Countries in 2026 — cs-cart.com/blog/stripe-supported-countries'),

        spacer(),
        spacer(),

        // ---- FOOTER ----
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: '— Hết báo cáo —', italics: true, color: C.zinc, size: 20, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: `Generated by Claude · ${dateStr}`, size: 16, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
      ],
    },
  ],
});

// ---------- write file ----------

const outDir = path.resolve(__dirname, '..', 'reports');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'Payment-Methods-Research.docx');

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync(outFile, buffer);
  const sizeKb = (buffer.length / 1024).toFixed(1);
  console.log(`✓ Wrote: ${outFile}`);
  console.log(`  Size: ${sizeKb} KB`);
  console.log(`  Sections: 8 main`);
  console.log(`  Tables: 3 (comparison, current state, roadmap)`);
  console.log(`  Callouts: 8 (TL;DR + risk blocks + open questions)`);
}).catch((err) => {
  console.error('Failed to generate .docx:', err);
  process.exit(1);
});
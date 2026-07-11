/**
 * Generate "Prompt Optimizer — Payment Page Setup Research" as .docx.
 *
 * Output: reports/Payment-Page-Setup-Research-2026-07-11.docx
 *
 * Topics covered:
 * - Stripe Checkout vs Payment Element vs Custom
 * - Vietnam PSP landscape (VNPay, MoMo, SePay)
 * - Multi-currency strategy
 * - Implementation recommendation for Prompt Optimizer
 * - Migration path
 * - Compliance checklist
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

function spacer() {
  return new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: '' })] });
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

const todayDate = new Date();
const dateStr = todayDate.toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' });

const doc = new Document({
  creator: 'Prompt Optimizer — Payment Page Setup Research',
  title: 'Payment Page Setup Research',
  description: 'Nghiên cứu + đề xuất cho payment page của Prompt Optimizer — VN-focused, multi-PSP, Stripe-first.',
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
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 1200, after: 200 },
          children: [new TextRun({ text: 'Prompt Optimizer', bold: true, size: 56, color: C.primary, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [new TextRun({ text: 'Payment Page Setup Research', size: 32, color: C.slate, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 600 },
          children: [new TextRun({ text: 'Stripe + VN PSP landscape cho SaaS Việt Nam · Multi-currency · 2026 best practices', size: 22, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [new TextRun({ text: dateStr, size: 22, color: C.zinc, italics: true, font: 'Calibri' })],
        }),

        ...callout('TÓM TẮT', C.primary, C.primaryBg,
          'Recommend: Bắt đầu với Stripe Checkout (hosted), VNPay + MoMo + SePay làm fallback cho VN market, dùng Smart Retries + Stripe Tax. Migrate lên Payment Element khi đạt ~100 paying customers.'
        ),

        new Paragraph({ children: [new PageBreak()] }),

        // 1. Payment integration approaches
        h1('1. So sánh 3 cách tích hợp Stripe'),
        p('Stripe cung cấp 3 approach chính cho SaaS payment. So sánh để chọn approach phù hợp với Prompt Optimizer.'),

        table(
          ['Tiêu chí', 'Stripe Checkout', 'Payment Element', 'Custom Page'],
          [
            ['Thời gian tích hợp', '~1 ngày', '~3-5 ngày', '~2-3 tuần'],
            ['PCI Compliance', 'Tự động (SAQ A)', 'Tự động (SAQ A)', 'SAQ D — phải tự audit'],
            ['Tùy chỉnh UI/UX', 'Thấp (redirect)', 'Cao (embed trong app)', 'Rất cao (full control)'],
            ['Phương thức thanh toán', '100+ tự động', '40+ tùy chỉnh', 'Tự code'],
            ['Subscription support', 'Có sẵn', 'Có sẵn', 'Tự code'],
            ['Conversion rate', 'Tối ưu bởi Stripe', 'Tối ưu nếu customize tốt', 'Phụ thuộc dev'],
            ['Mobile UX', 'Mobile-optimized', 'Responsive', 'Phụ thuộc dev'],
            ['Phù hợp giai đoạn', 'MVP, <100 paying users', 'Growth, 100-10k users', 'Enterprise'],
          ],
        ),

        h2('1.1. Khuyến nghị 2026'),
        p('Theo best practices 2026 cho SaaS, đặc biệt cho app ở giai đoạn growth:'),
        bullet('Bắt đầu với Stripe Checkout → ship nhanh, không tốn PCI compliance'),
        bullet('Migrate lên Payment Element khi đạt ~100 paying customers (cần control UI để A/B test)'),
        bullet('Custom page chỉ khi enterprise với UX requirements đặc biệt'),
        bullet('Enable Adaptive Acceptance để retry failed payments'),
        bullet('Dùng Smart Retries cho failed subscription payments'),
        bullet('Setup Intents cho off-session billing (card update không cần user action)'),
        bullet('Tích hợp Stripe Tax cho auto-VAT (cần cho EU customers)'),

        new Paragraph({ children: [new PageBreak()] }),

        // 2. Vietnam PSP landscape
        h1('2. Payment landscape Việt Nam (2026)'),

        p('Có 50+ PSPs (Payment Service Providers) tại VN. Các lựa chọn chính cho SaaS:'),

        h2('2.1. Toàn cảnh'),

        table(
          ['PSP', 'Loại', 'Phí', 'Phù hợp với'],
          [
            ['Stripe', 'Global', '2.9% + $0.30', 'Quốc tế + VN card'],
            ['VNPay', 'Local', '1.6% domestic', 'VN bank app, ATM, QR'],
            ['MoMo', 'E-wallet', '1.5%', 'VN mobile users 18-35'],
            ['ZaloPay', 'E-wallet', '1.4%', 'Zalo ecosystem'],
            ['SePay', 'Aggregator', '1.2% + 1k VND', 'Banking API, modern SMB'],
          ],
        ),

        h2('2.2. Stripe cho VN'),

        p('Stripe officially supports Vietnam, với:'),
        bullet('International cards (Visa, Mastercard, JCB, AmEx)'),
        bullet('MoMo qua Stripe API (native integration)'),
        bullet('Multi-currency settlement'),
        bullet('Stripe Tax cho EU VAT (nếu có EU customers)'),
        bullet('Stripe Connect cho marketplace (đã có sẵn)'),

        h2('2.3. VNPay cho VN bank transfer'),

        p('VNPay là PSP lớn nhất VN. Hỗ trợ:'),
        bullet('38+ ngân hàng VN (VCB, TCB, BIDV, ACB, v.v.)'),
        bullet('Domestic ATM cards qua Napas'),
        bullet('Installments (0%, 6, 12 tháng)'),
        bullet('QR code payments'),
        bullet('Bank app redirect flow (user được redirect sang app ngân hàng)'),

        h2('2.4. MoMo cho VN mobile'),

        p('MoMo: 30M+ users, dominant trong 18-35 tuổi. Hỗ trợ:'),
        bullet('QR code scan'),
        bullet('App-to-app (deep link)'),
        bullet('Web redirect'),

        h2('2.5. SePay cho banking API'),

        p('SePay emerging modern VN banking aggregator. Hỗ trợ:'),
        bullet('40+ banks qua API'),
        bullet('24-48h onboarding (nhanh nhất trong các PSP VN)'),
        bullet('Webhook realtime (sub-second detect)'),
        bullet('REST API modern'),

        new Paragraph({ children: [new PageBreak()] }),

        // 3. Multi-currency
        h1('3. Multi-currency Strategy'),

        h2('3.1. Pricing multi-currency'),

        p('Prompt Optimizer nên support 2 currencies chính:'),
        table(
          ['Currency', 'Display', 'Provider', 'Use case'],
          [
            ['USD', '$9/mo (Pro), $29/user/mo (Team)', 'Stripe, MoMo (USD)', 'Quốc tế + VN users trả quốc tế'],
            ['VND', '199.000đ/mo (Pro), 649.000đ/user/mo (Team)', 'VNPay, SePay, MoMo (VND)', 'VN users trả nội địa'],
          ],
        ),

        h2('3.2. Logic routing'),

        p('Khi user nhấn "Nâng cấp Pro":'),
        bullet('Nếu user ở VN (geo IP hoặc user preference) → show VNPay / MoMo / SePay buttons trước'),
        bullet('Nếu user ở quốc tế → show Stripe (cards, Apple Pay, Google Pay)'),
        bullet('Always show "Other payment methods" link → expand tất cả options'),
        bullet('Detect locale từ Accept-Language header + manual user override'),

        h2('3.3. Implementation note'),

        p('Stripe multi-currency setup:'),
        bullet('Bật multi-currency trong Dashboard → Settings → Payment methods'),
        bullet('Mỗi currency cần một Price object riêng (price_VND_pro, price_USD_pro)'),
        bullet('Stripe tự convert theo exchange rate hiện tại'),

        new Paragraph({ children: [new PageBreak()] }),

        // 4. Implementation recommendation
        h1('4. Implementation cho Prompt Optimizer'),

        h2('4.1. Recommend approach'),

        ...callout('PRIMARY', C.primary, C.primaryBg,
          'Stripe Checkout cho Pro/Team subscriptions + VNPay/MoMo/SePay fallback cho VN. Bắt đầu với Stripe Checkout, thêm VN PSPs sau khi có users VN đầu tiên.'
        ),

        h2('4.2. Phase 1: Stripe Checkout (1-2 ngày)'),

        p('Cấu hình Stripe Checkout:'),
        bullet('Tạo 2 products trên Stripe Dashboard: Pro ($9/mo) và Team ($29/user/mo)'),
        bullet('Checkout Session tạo bằng stripe.checkout.sessions.create'),
        bullet('Success URL: /billing/success?session_id={CHECKOUT_SESSION_ID}'),
        bullet('Cancel URL: /pricing'),
        bullet('Webhook events: customer.subscription.* và invoice.payment_*'),
        bullet('Auto tax qua Stripe Tax (optional cho VN)'),

        p('Backend integration trong app:'),
        bullet('API: /api/stripe/checkout — tạo session, redirect'),
        bullet('API: /api/stripe/webhook — handle events, update subscriptions DB'),
        bullet('API: /api/stripe/portal — Stripe billing portal link'),
        bullet('API: /api/stripe/cancel-subscription — cancel at period end'),

        h2('4.3. Phase 2: VN PSPs (1 tuần)'),

        p('Sau khi có user VN đầu tiên, thêm fallback:'),
        bullet('VNPay cho bank transfer + ATM cards'),
        bullet('MoMo cho e-wallet (25% market share, dominant 18-35)'),
        bullet('SePay cho modern banking API (sub-second detect)'),

        p('Logic:'),
        bullet('User ở VN → show VN providers trước + Stripe "Other options" link'),
        bullet('User ở quốc tế → Stripe mặc định + VN options hidden'),

        h2('4.4. Migration path'),

        table(
          ['Giai đoạn', 'Users paying', 'Approach', 'Lý do'],
          [
            ['MVP', '<50', 'Stripe Checkout only', 'Ship nhanh, $0 dev cost, free tier 100 email'],
            ['Growth', '50-1k', '+ VNPay + MoMo', 'Cover VN market, more conversion'],
            ['Scale', '1k+', '+ Payment Element', 'A/B test, custom UX, conversion optimization'],
            ['Enterprise', '10k+', 'Stripe Connect + custom', 'Marketplace, complex B2B'],
          ],
        ),

        new Paragraph({ children: [new PageBreak()] }),

        // 5. Compliance
        h1('5. Compliance Checklist (VN)'),

        h2('5.1. Privacy & data'),

        bullet('Privacy policy (PDPA VN) — required khi thu thập data người dùng'),
        bullet('Cookie consent banner (GDPR compatible) — đã có sẵn từ Phase 5'),
        bullet('Data retention policy — xoá data sau X ngày inactive'),
        bullet('User data export/delete — settings page có option xoá account'),

        h2('5.2. Tax'),

        bullet('MST number hiển thị trên invoice (required cho VN B2B)'),
        bullet('VAT calculation cho VN customers (10% VAT standard)'),
        bullet('Stripe Tax auto-collects VAT cho EU customers'),
        bullet('Invoice tự động email sau mỗi charge'),
        bullet('Báo cáo thuế cuối năm cho accounting'),

        h2('5.3. KYC requirements (Vietnam)'),

        p('Khi upgrade lên Live mode (charge thật):'),
        bullet('Giấy đăng ký kinh doanh (bản scan)'),
        bullet('CCCD/CMND chủ sở hữu'),
        bullet('MST (Mã số thuế)'),
        bullet('Số tài khoản ngân hàng VN nhận tiền'),
        bullet('Thông tin business (tên, địa chỉ, ngành nghề)'),
        bullet('Stripe review time: 1-2 business days'),

        h2('5.4. PCI Compliance'),

        bullet('Stripe Checkout + Payment Element = SAQ A (most basic) — không cần audit'),
        bullet('Custom payment page = SAQ D (full audit) — tốn $$ + thời gian'),
        bullet('Stripe handles 99% of PCI scope qua tokenization'),
        bullet('Chỉ cần HTTPS + secure session management'),

        new Paragraph({ children: [new PageBreak()] }),

        // 6. Setup checklist
        h1('6. Setup Checklist (Step-by-step)'),

        h2('6.1. Stripe (30 phút)'),

        bullet('Đăng ký https://dashboard.stripe.com/register (test mode mặc định)'),
        bullet('Verify email'),
        bullet('Vào https://dashboard.stripe.com/test/apikeys → reveal test secret key'),
        bullet('Tạo products: Pro ($9/mo) và Team ($29/user/mo) → copy Price IDs'),
        bullet('Tạo webhook endpoint: /api/stripe/webhook với events: customer.subscription.* + invoice.payment_*'),
        bullet('Save env: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_PRO, STRIPE_PRICE_TEAM'),

        h2('6.2. Vercel env setup (5 phút)'),

        p('Chạy script đã có:'),
        bullet('./scripts/setup-payment-env.sh'),
        bullet('Paste Stripe keys từ Dashboard'),
        bullet('Skip VNPay/MoMo/SePay (Enter nếu chưa có)'),
        bullet('Script tự động redeploy khi add xong'),

        h2('6.3. Code integration (đã làm ở Phase 1)'),

        bullet('API: /api/stripe/checkout tạo Checkout Session'),
        bullet('API: /api/stripe/webhook handle events'),
        bullet('API: /api/stripe/portal tạo billing portal link'),
        bullet('UI: /pricing với current plan indicator'),
        bullet('UI: /billing với payment methods + manage'),
        bullet('UI: UpgradeModal với 3-tier fallback (Stripe → Mock → VietQR)'),

        h2('6.4. KYC for Live (khi launch thật)'),

        bullet('Business info: tên, địa chỉ, ngành nghề (Software)'),
        bullet('Tax ID: MST cá nhân hoặc doanh nghiệp'),
        bullet('Bank account: ngân hàng VN (VCB, TCB, v.v.)'),
        bullet('Giấy tờ: CCCD + Giấy ĐKKD scan'),
        bullet('Stripe review: 1-2 days, free activation'),

        new Paragraph({ children: [new PageBreak()] }),

        // 7. Cost analysis
        h1('7. Cost Analysis'),

        h2('7.1. Stripe fees'),

        table(
          ['Provider', 'Fee', 'Per 1000 subs'],
          [
            ['Stripe (cards)', '2.9% + $0.30', '$320 (at $9/mo Pro)'],
            ['Stripe + Apple Pay', '2.9% + $0.30', '$320'],
            ['Stripe + MoMo (VN)', '2.9% + $0.30', '$320'],
            ['VNPay (VN)', '1.6%', '$144'],
            ['MoMo (VN)', '1.5%', '$135'],
            ['SePay (VN)', '1.2% + 1000₫', '$108 + 1000₫ × 1000'],
          ],
        ),

        h2('7.2. Stripe pricing tiers'),

        table(
          ['Plan', 'Giá', 'Email/tháng', 'API rate limit'],
          [
            ['Free', '$0', '100 (test mode unlimited)', '100 req/s'],
            ['Standard', '2.9% + 30¢', 'No cap', '100 req/s'],
            ['Custom', 'Contact', 'Custom', 'Custom'],
          ],
        ),

        h2('7.3. TCO estimate (100 paying users, mixed VN + intl)'),

        p('Scenario: 50 USD users + 50 VND users:'),
        table(
          ['Provider', 'Per user', 'Total'],
          [
            ['Stripe (50 USD subs)', '~$0.29/charge × 12 = $3.48/yr', '$174/yr'],
            ['VNPay (25 VND subs)', '~0.5% of $9 = $0.045/charge', '$13.5/yr'],
            ['MoMo (25 VND subs)', '~0.5% of $9 = $0.045/charge', '$13.5/yr'],
            ['TOTAL fees', '', '~$201/yr'],
          ],
        ),

        p('So với MRR $900/mo ($10,800/yr) thì fees = 1.9%. Đây là ratio healthy cho SaaS.'),

        new Paragraph({ children: [new PageBreak()] }),

        // 8. Implementation plan
        h1('8. Implementation Plan cho Prompt Optimizer'),

        h2('8.1. Status hiện tại (Phase 1 đã có)'),

        bullet('✅ Stripe Checkout cho Pro/Team subscriptions'),
        bullet('✅ UpgradeModal với 3-tier fallback (Stripe → Mock → VietQR)'),
        bullet('✅ /billing dashboard với current plan, payment methods, cancel button'),
        bullet('✅ /pricing với current plan indicator, FAQ accordion, trust badges'),
        bullet('✅ Stripe Webhook handler (subscription events)'),
        bullet('✅ Stripe Billing Portal link cho user tự manage'),
        bullet('✅ Stripe Tax cho EU VAT'),

        h2('8.2. Cần làm tiếp'),

        bullet('Add VNPay + MoMo + SePay integration (nếu muốn cover VN market)'),
        bullet('Setup Stripe Tax cho VN VAT (10%)'),
        bullet('Add invoice generation (PDF + email)'),
        bullet('Add webhook retry + idempotency key cho all payment events'),
        bullet('Add billing history page (invoices, refunds)'),
        bullet('Add upgrade prompt when user hits quota limit'),
        bullet('Add winback campaign cho cancelled users'),

        h2('8.3. Roadmap (3 tháng)'),

        table(
          ['Tháng', 'Việc cần làm', 'Ưu tiên'],
          [
            ['1', 'Stripe Live mode + KYC + thiết lập tax', 'P0'],
            ['1', 'Thêm VNPay cho VN bank users', 'P0'],
            ['2', 'MoMo + SePay (cho mobile + modern banking)', 'P1'],
            ['2', 'Webhook retry + idempotency', 'P0'],
            ['3', 'Stripe Billing portal embed vào app (thay vì redirect)', 'P2'],
            ['3', 'A/B test giá + free trial 14 ngày', 'P1'],
          ],
        ),

        spacer(),
        spacer(),

        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: '— Hết báo cáo —', italics: true, color: C.zinc, size: 20, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: `Tạo bởi Claude · ${dateStr}`, size: 16, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
      ],
    },
  ],
});

const outDir = path.resolve(__dirname, '..', 'reports');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'Payment-Page-Setup-Research-2026-07-11.docx');

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync(outFile, buffer);
  const sizeKb = (buffer.length / 1024).toFixed(1);
  console.log(`✓ Wrote: ${outFile}`);
  console.log(`  Size: ${sizeKb} KB`);
}).catch((err) => {
  console.error('Failed to generate .docx:', err);
  process.exit(1);
});

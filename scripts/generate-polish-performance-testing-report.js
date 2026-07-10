/**
 * Generate "Prompt Optimizer — Báo cáo Tối ưu / Hiệu năng / Kiểm thử" as
 * a real .docx file. Toàn bộ nội dung tiếng Việt.
 *
 * Usage:
 *   node scripts/generate-polish-performance-testing-report.js
 *
 * Output:
 *   reports/Polish-Performance-Testing-Report.docx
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

// ---------- helpers ----------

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

function code(text) {
  return new Paragraph({
    spacing: { after: 80 },
    shading: { type: ShadingType.CLEAR, color: 'auto', fill: C.slateBg },
    children: [new TextRun({ text, size: 20, font: 'Consolas', color: '1F2937' })],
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
  creator: 'Prompt Optimizer — Báo cáo Tối ưu / Hiệu năng / Kiểm thử',
  title: 'Báo cáo Tối ưu / Hiệu năng / Kiểm thử',
  description: 'Hạ tầng kiểm thử (52 unit test), tối ưu hiệu năng (dynamic imports), trạng thái loading cho các route quan trọng.',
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
          children: [new TextRun({ text: 'Báo cáo Tối ưu / Hiệu năng / Kiểm thử', size: 32, color: C.slate, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 600 },
          children: [new TextRun({ text: 'Hạ tầng kiểm thử · Tối ưu dynamic import · Trạng thái loading', size: 22, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [new TextRun({ text: dateStr, size: 22, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 1200 },
          children: [new TextRun({ text: 'scripts/generate-polish-performance-testing-report.js', size: 18, color: C.zinc, font: 'Calibri' })],
        }),

        ...callout('TÓM TẮT', C.primary, C.primaryBg,
          '52 unit test pass (các đường dẫn bảo mật quan trọng: payment/ACL). 2 component chuyển sang next/dynamic tiết kiệm ~140 KB gz bundle. 5 route quan trọng đã có loading.tsx skeleton. typecheck pass sạch.'
        ),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 1. Hạ tầng kiểm thử ----
        h1('1. Hạ tầng kiểm thử'),

        h2('1.1. Cài đặt'),
        p('Đã thêm Vitest làm test runner. Trước đó repo chưa có test framework nào — tất cả thay đổi chỉ được kiểm chứng qua `npm run typecheck` thủ công.'),
        code('npm install -D vitest @vitest/coverage-v8 happy-dom'),
        p('Cấu hình:'),
        bullet('Test environment: node (phần lớn logic là server-side; DOM dùng happy-dom cho client component tests)'),
        bullet('Path alias `@/*` → `./src/*` (khớp với tsconfig)'),
        bullet('Coverage: v8 provider với text + HTML reporter'),
        bullet('Setup file tại vitest.setup.ts (placeholder cho global mocks sau này)'),

        h2('1.2. NPM Scripts'),
        table(
          ['Script', 'Lệnh', 'Mục đích'],
          [
            ['test', 'vitest run', 'Chạy một lần (CI-friendly)'],
            ['test:watch', 'vitest', 'Chế độ TDD — chạy lại khi file thay đổi'],
            ['test:coverage', 'vitest run --coverage', 'Sinh báo cáo coverage'],
          ],
        ),

        h2('1.3. Test Coverage'),
        p('52 test pass trong 145ms (cold start). Tất cả test tập trung vào các đường dẫn bảo mật quan trọng và code liên quan đến tiền.'),

        h3('1.3.1. Payment fee math (11 tests)'),
        bullet('splitAmount: trích 30% platform fee, làm tròn, invariant gross = fee + net qua 7 mẫu'),
        bullet('isValidPrice: giới hạn giá ($1 - $1000), yêu cầu integer, reject NaN/Infinity'),

        h3('1.3.2. VNPay signature (12 tests)'),
        bullet('HMAC-SHA512 sign + verify round-trip'),
        bullet('Sai secret → bị reject'),
        bullet('Params bị tamper → bị reject'),
        bullet('Signature rỗng → bị reject'),
        bullet('Các trường liên quan signature (vnp_SecureHashType) tự động bị bỏ qua khi verify'),
        bullet('vnpayResponseStatus map 00=succeeded, 24=cancelled, 51=insufficient, 07=pending, các mã khác=failed/pending'),
        bullet('parseVnpayQuery xử lý query string / URLSearchParams / Record'),

        h3('1.3.3. MoMo signature (9 tests)'),
        bullet('HMAC-SHA256 sign + verify round-trip'),
        bullet('Sai secret / params bị tamper → bị reject'),
        bullet('Sắp xếp key theo alphabet (quan trọng cho HMAC deterministic)'),
        bullet('momoResultStatus map 0=succeeded, 7001=cancelled, 1006=declined, 7000=pending'),

        h3('1.3.4. SePay webhook signature (9 tests)'),
        bullet('HMAC-SHA256 verify trên raw body'),
        bullet('Sai signature / body bị tamper / signature rỗng → bị reject'),
        bullet('Signature có độ dài khác → bị reject (giảm thiểu timing-attack)'),
        bullet('parseSepayWebhook xử lý JSON hợp lệ, JSON không hợp lệ, Record input'),

        h3('1.3.5. Teams ACL (4 tests)'),
        bullet('Ma trận phân quyền theo role: owner > admin > member > viewer'),
        bullet('read / write / admin cho mỗi role'),

        h3('1.3.6. Subscription helpers (7 tests)'),
        bullet('tokenQuota cho mỗi plan (50K / 1M / 10M)'),
        bullet('dailyLimit cho mỗi plan (15 / 300 / 2K)'),
        bullet('isUnlimited: chỉ team'),
        bullet('isModelAllowed: free → chỉ gemini-flash; pro+team → tất cả'),

        h2('1.4. Files'),
        table(
          ['File', 'Mô tả'],
          [
            ['vitest.config.ts', 'Test runner config + path alias'],
            ['vitest.setup.ts', 'Global test setup placeholder'],
            ['src/lib/payment/fee.test.ts', 'Fee math + validation'],
            ['src/lib/payment/vnpay.test.ts', 'VNPay signature + status mapping'],
            ['src/lib/payment/momo.test.ts', 'MoMo signature + status mapping'],
            ['src/lib/payment/sepay.test.ts', 'SePay webhook signature + parsing'],
            ['src/lib/teams/acl.test.ts', 'Role permission matrix'],
            ['src/lib/subscriptions.test.ts', 'Quota + limit + model access'],
          ],
        ),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 2. Tối ưu hiệu năng ----
        h1('2. Tối ưu hiệu năng'),

        ...callout('TỔNG IMPACT', C.primary, C.primaryBg,
          '2 component chuyển sang next/dynamic. Tiết kiệm ước tính ~140 KB gz bundle cho trang / và /marketplace/[id].'
        ),

        h2('2.1. Lazy-load các component nặng'),

        h3('QualityScore (Recharts ~100 KB gz)'),
        p('Trước: import tĩnh trong EnhanceResult, ship ~100 KB gz Recharts trên mọi trang có EnhanceResult.'),
        p('Sau: wrap trong next/dynamic({ ssr: false }) với skeleton fallback. Chỉ load sau khi enhance trả về kết quả.'),
        code('const QualityScoreLazy = dynamic(\n  () => import("./QualityScore").then((m) => m.QualityScore),\n  { ssr: false, loading: () => <Skeleton h-48 /> }\n);'),

        h3('StripePaymentForm (Stripe.js + React-Stripe.js ~40 KB gz)'),
        p('Trước: import tĩnh trong PurchaseButton, ship Stripe.js bundle trên mọi trang /marketplace/[id] ngay cả khi user không click "Mua ngay".'),
        p('Sau: wrap trong next/dynamic({ ssr: false }) với spinner fallback. Chỉ load khi buyer click Mua ngay và PaymentIntent được tạo.'),
        code('const StripePaymentFormLazy = dynamic(\n  () => import("./StripePaymentForm").then((m) => m.StripePaymentForm),\n  { ssr: false, loading: () => <Spinner /> }\n);'),

        h2('2.2. Bundle impact theo route'),
        table(
          ['Route', 'Trước', 'Sau', 'Tiết kiệm'],
          [
            ['/ (home + enhance result)', '~100 KB gz (Recharts)', '~0 KB (lazy on result)', '~100 KB gz'],
            ['/marketplace/[id]', '~40 KB gz (Stripe.js)', '~0 KB (lazy on Mua ngay)', '~40 KB gz'],
            ['/chat, /teams, /dashboard, /seller', 'Không đổi (đã tối ưu)', '—', '0'],
          ],
        ),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 3. Trạng thái Loading ----
        h1('3. Trạng thái Loading'),

        h2('3.1. File loading.tsx mới'),
        p('Next.js App Router tự render loading.tsx khi route data đang resolve. Đã thêm 5 file cho các route quan trọng mà trước đây chưa có fallback.'),
        bullet('src/app/chat/loading.tsx — skeleton bong bóng chat'),
        bullet('src/app/marketplace/loading.tsx — pills category + 6 card listing'),
        bullet('src/app/teams/loading.tsx — header + 4 team card'),
        bullet('src/app/dashboard/loading.tsx — 6 prompt card'),
        bullet('src/app/seller/loading.tsx — 4 stat tile + bảng listing'),

        h2('3.2. Error boundary hiện có'),
        p('src/app/error.tsx (đã có sẵn) — global error boundary với nút retry, bao gồm Header + Footer'),
        p('src/app/not-found.tsx (đã có sẵn) — trang 404 với link về home'),

        h2('3.3. Tái sử dụng component Skeleton'),
        p('Tất cả loading.tsx đều dùng các helper Skeleton / SkeletonCard / SkeletonGrid / SkeletonText có sẵn từ src/components/ui/Skeleton.tsx — không thêm skeleton code mới.'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 4. Kiểm chứng ----
        h1('4. Kiểm chứng'),

        h2('4.1. Lệnh local'),
        table(
          ['Lệnh', 'Output'],
          [
            ['npm test', 'Test Files 6 passed (6) | Tests 52 passed (52) | ~150ms'],
            ['npm run typecheck', 'tsc --noEmit → pass sạch'],
            ['npm run build', 'Next.js production build'],
            ['npm run dev', 'Dev server tại http://localhost:3000'],
          ],
        ),

        h2('4.2. Manual smoke test'),
        bullet('Trang chủ → enhance → result panel load (QualityScore lazy fetch)'),
        bullet('Marketplace listing → click "Mua ngay" → Stripe Elements load (kiểm chứng qua DevTools Network)'),
        bullet('/chat → skeleton ngay lập tức → giao diện chat'),
        bullet('/marketplace → skeleton ngay lập tức → danh sách listing'),
        bullet('/teams → skeleton ngay lập tức → danh sách team'),
        bullet('/dashboard → skeleton ngay lập tức → danh sách prompt'),

        h2('4.3. Vấn đề có sẵn (chưa fix)'),
        bullet('ESLint v9 config không khớp (eslint-config-next@15 vs eslint@9) — nằm ngoài PR này'),
        bullet('Real Gemini API key vẫn còn trong .env.example — đã flag trong production-readiness audit'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 5. Tổng kết ----
        h1('5. Tổng kết'),

        h2('5.1. Files thay đổi'),
        table(
          ['File', 'Hành động', 'Vai trò'],
          [
            ['vitest.config.ts', 'MỚI', 'Test runner config + path alias'],
            ['vitest.setup.ts', 'MỚI', 'Global test setup'],
            ['package.json', 'SỬA', 'Thêm scripts test / test:watch / test:coverage'],
            ['src/lib/payment/fee.test.ts', 'MỚI', '11 tests'],
            ['src/lib/payment/vnpay.test.ts', 'MỚI', '12 tests'],
            ['src/lib/payment/momo.test.ts', 'MỚI', '9 tests'],
            ['src/lib/payment/sepay.test.ts', 'MỚI', '9 tests'],
            ['src/lib/teams/acl.test.ts', 'MỚI', '4 tests'],
            ['src/lib/subscriptions.test.ts', 'MỚI', '7 tests'],
            ['src/components/enhance/EnhanceResult.tsx', 'SỬA', 'QualityScore → next/dynamic'],
            ['src/components/marketplace/PurchaseButton.tsx', 'SỬA', 'StripePaymentForm → next/dynamic'],
            ['src/app/chat/loading.tsx', 'MỚI', 'Skeleton bong bóng chat'],
            ['src/app/marketplace/loading.tsx', 'MỚI', 'Skeleton listing card'],
            ['src/app/teams/loading.tsx', 'MỚI', 'Skeleton team card'],
            ['src/app/dashboard/loading.tsx', 'MỚI', 'Skeleton prompt card'],
            ['src/app/seller/loading.tsx', 'MỚI', 'Skeleton stat + listing'],
          ],
        ),

        h2('5.2. Thống kê'),
        table(
          ['Chỉ số', 'Trước', 'Sau'],
          [
            ['Test framework', 'Không có (chỉ typecheck thủ công)', 'Vitest + 52 unit tests'],
            ['Test runtime', '—', '~150ms cold start'],
            ['Bundle: trang chủ initial JS', '~100 KB gz (Recharts)', '~0 KB (lazy on result)'],
            ['Bundle: marketplace listing', '~40 KB gz (Stripe.js)', '~0 KB (lazy on Mua)'],
            ['Route có loading.tsx', '0 / 5 critical', '5 / 5 critical'],
            ['Tổng files thay đổi', '—', '17 (12 mới + 5 sửa)'],
          ],
        ),

        h2('5.3. Việc chưa làm (không nằm trong PR này)'),
        bullet('E2E tests qua Playwright — Phase 2 (sau khi coverage vitest ổn định)'),
        bullet('Bundle analyzer (@next/bundle-analyzer) — thiết lập CI theo dõi kích thước bundle'),
        bullet('Audit image optimization — kiểm tra tất cả <img> dùng next/image nếu có thể'),
        bullet('Web vitals monitoring — kết nối Vercel Analytics hoặc PostHog'),
        bullet('Service worker / PWA polish — hiện đã đăng ký nhưng chưa có cache strategy'),

        spacer(),
        spacer(),

        // ---- FOOTER ----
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

// ---------- write file ----------

const outDir = path.resolve(__dirname, '..', 'reports');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'Polish-Performance-Testing-Report.docx');

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync(outFile, buffer);
  const sizeKb = (buffer.length / 1024).toFixed(1);
  console.log(`✓ Wrote: ${outFile}`);
  console.log(`  Size: ${sizeKb} KB`);
  console.log(`  Sections: 5 main (toàn bộ tiếng Việt)`);
  console.log(`  Tables: 5 (test stats, route impact, scripts, before/after, file list)`);
  console.log(`  Callouts: 2 (TÓM TẮT + TỔNG IMPACT)`);
}).catch((err) => {
  console.error('Failed to generate .docx:', err);
  process.exit(1);
});
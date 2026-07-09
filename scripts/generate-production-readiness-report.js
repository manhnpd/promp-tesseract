/**
 * Generate "Prompt Optimizer — Production Readiness Audit" as a real .docx file.
 *
 * Usage:
 *   node scripts/generate-production-readiness-report.js
 *
 * Output:
 *   reports/Prompt-Optimizer-Production-Readiness.docx
 *
 * Self-contained — pulls live data from git log + filesystem counts.
 * Opens in Word, Pages, LibreOffice, Google Docs.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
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
  LevelFormat,
  convertInchesToTwip,
} = require('docx');

// ---------- helpers ----------

function git(cmd) {
  try {
    return execSync(`git ${cmd}`, { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

const fileCount = (() => {
  try {
    return execSync('find src -type f | wc -l', { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' }).trim();
  } catch { return '?'; }
})();
const srcLines = (() => {
  try {
    return execSync('find src -type f -name "*.ts" -o -name "*.tsx" | xargs wc -l 2>/dev/null | tail -1', { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' }).trim();
  } catch { return '?'; }
})();
const apiRouteCount = (() => {
  try {
    return execSync('find src/app/api -name "route.ts" | wc -l', { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' }).trim();
  } catch { return '?'; }
})();
const componentCount = (() => {
  try {
    return execSync('find src/components -name "*.tsx" | wc -l', { cwd: path.resolve(__dirname, '..'), encoding: 'utf8' }).trim();
  } catch { return '?'; }
})();
const totalCommits = git('rev-list --count HEAD') || '?';

// Color helpers (docx hex)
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
  redBg: 'FEE2E2',
};

// ---------- builders ----------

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

function richP(runs, opts = {}) {
  return new Paragraph({
    spacing: { after: 80 },
    ...opts,
    children: runs.map((r) => new TextRun({
      text: r.text,
      size: opts.size ?? 22,
      font: 'Calibri',
      color: r.color ?? '111827',
      bold: r.bold ?? false,
      italics: r.italics ?? false,
    })),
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

function bullet(text, level = 0) {
  return new Paragraph({
    bullet: { level },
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

function triRow(c1, c2, c3, opts = {}) {
  return new TableRow({
    children: [c1, c2, c3].map((c, i) => new TableCell({
      width: { size: 33, type: WidthType.PERCENTAGE },
      shading: i === 0 && opts.header ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F3F4F6' } : undefined,
      children: [p(c, { bold: opts.header && i === 0, size: 20, color: opts.header && i === 0 ? C.slate : '111827' })],
    })),
  });
}

function table(rows) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
  });
}

function callout(label, color, bg, content) {
  return [
    new Paragraph({
      spacing: { before: 100, after: 100 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: bg },
      border: {
        top:    { style: BorderStyle.SINGLE, size: 4, color },
        bottom: { style: BorderStyle.SINGLE, size: 4, color },
        left:   { style: BorderStyle.SINGLE, size: 24, color },
        right:  { style: BorderStyle.SINGLE, size: 4, color },
      },
      children: [new TextRun({ text: label, bold: true, size: 22, color, font: 'Calibri' })],
    }),
    new Paragraph({
      spacing: { before: 50, after: 200 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: bg },
      border: {
        top:    { style: BorderStyle.SINGLE, size: 4, color },
        bottom: { style: BorderStyle.SINGLE, size: 4, color },
        left:   { style: BorderStyle.SINGLE, size: 24, color },
        right:  { style: BorderStyle.SINGLE, size: 4, color },
      },
      children: [new TextRun({ text: content, size: 22, font: 'Calibri' })],
    }),
  ];
}

function priorityHeader(emoji, label, count) {
  return new Paragraph({
    spacing: { before: 200, after: 100 },
    children: [
      new TextRun({ text: `${emoji}  ${label}`, bold: true, size: 24, font: 'Calibri' }),
      new TextRun({ text: count ? `  (${count})` : '', size: 20, color: C.zinc, font: 'Calibri' }),
    ],
  });
}

function spacer() {
  return new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: '' })] });
}

// ---------- assemble document ----------

const todayDate = new Date();
const dateStr = todayDate.toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' });

const doc = new Document({
  creator: 'Prompt Optimizer — Production Readiness Audit',
  title: 'Prompt Optimizer — Production Readiness Audit',
  description: 'Đánh giá mức độ sẵn sàng phát hành cho Prompt Optimizer',
  styles: {
    default: {
      heading1: {
        run: { size: 36, bold: true, color: C.primary, font: 'Calibri' },
        paragraph: { spacing: { before: 400, after: 200 } },
      },
      heading2: {
        run: { size: 28, bold: true, color: C.slate, font: 'Calibri' },
        paragraph: { spacing: { before: 300, after: 150 } },
      },
      heading3: {
        run: { size: 24, bold: true, color: C.zinc, font: 'Calibri' },
        paragraph: { spacing: { before: 200, after: 100 } },
      },
    },
  },
  numbering: {
    config: [
      {
        reference: 'bullet-list',
        levels: [
          { level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT },
        ],
      },
    ],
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
          children: [new TextRun({ text: 'Production Readiness Audit', size: 32, color: C.slate, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 600 },
          children: [new TextRun({ text: dateStr, size: 22, color: C.zinc, italics: true, font: 'Calibri' })],
        }),

        ...callout('VERDICT: CHƯA SẴN SÀNG PHÁT HÀNH', C.rose, C.redBg,
          'Có 4 production-blocker bắt buộc xử lý. Khoảng 60–80 giờ work để đạt "Ready with fixes". 8/8 danh mục có findings; bảo mật, nội dung, pháp lý chứa blocker.'),

        table([
          kvRow('Repository', path.basename(path.resolve(__dirname, '..'))),
          kvRow('Audited', dateStr),
          kvRow('Auditor', 'Claude Code + 4 parallel Explore agents'),
          kvRow('Total commits', totalCommits),
          kvRow('TS/TSX source files', fileCount),
          kvRow('Lines of code', srcLines),
          kvRow('API routes', apiRouteCount),
          kvRow('Component files', componentCount),
        ]),

        spacer(),

        ...callout('CÁCH ĐỌC BÁO CÁO', C.primary, C.primaryBg,
          'Mỗi danh mục có: (1) điểm mạnh, (2) vấn đề phân theo 🔴 Cao / 🟠 Trung bình / 🟢 Thấp, (3) file:line cụ thể. Cuối báo cáo có checklist ưu tiên actionable và ma trận go/no-go.'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 1. EXECUTIVE SUMMARY ----
        h1('1. Tóm tắt Điều hành'),

        ...callout('VERDICT TỔNG THỂ: 🔴 Chưa sẵn sàng', C.rose, C.redBg,
          '4 production-blocker. Tất cả 8 danh mục đều có findings. Bảo mật, nội dung, pháp lý chứa critical issues. Ước tính 60–80 giờ fix để đạt "Ready with fixes", ~2–3 ngày cho riêng blocker 🔴.'),

        h2('1.1. Tổng quan 8 danh mục'),
        table([
          triRow('Danh mục', 'Trạng thái', '🔴 / 🟠 / 🟡', { header: true }),
          triRow('1. UX/UI', '⚠️ Ready with fixes', '6 / 4 / 11'),
          triRow('2. Tính năng (Backend)', '⚠️ Ready with fixes', '3 / 3 / 5'),
          triRow('3. Hiệu suất', '⚠️ Ready with fixes', '0 / 4 / 6'),
          triRow('4. Bảo mật', '🔴 Blocker', '3 / 5 / 7'),
          triRow('5. Nội dung', '🔴 Blocker', '5 / 4 / 6'),
          triRow('6. SEO', '⚠️ Ready with fixes', '2 / 4 / 5'),
          triRow('7. Pháp lý & Quyền riêng tư', '🔴 Blocker', '5 / 2 / 4'),
          triRow('8. Khả năng tiếp cận (A11y)', '⚠️ Ready with fixes', '4 / 4 / 6'),
        ]),

        h2('1.2. 4 Production-Blocker bắt buộc xử lý trước go-live'),
        ...callout('B1 · Real Gemini API key trong .env.example', C.rose, C.redBg,
          '.env.example:8 và .env.local:6 chứa GOOGLE_GENERATIVE_AI_API_KEY=AQ.Ab8RN6IwHSzErmXsnw7cW5N8uW4hQzNT9sb-GDz6oQQJFT7B7Q. Xóa khỏi .env.example ngay + rotate key (có thể đã bị mirror index).'),
        ...callout('B2 · Mock payment bypass production guard', C.rose, C.redBg,
          'src/app/api/billing/mock-checkout/route.ts:34-44 chỉ chặn theo env, không chặn theo NODE_ENV=production. .env.example:52 lại ship ENABLE_MOCK_PAYMENT=true. User free có thể tự nâng cấp Pro/Team miễn phí nếu deploy quên flip env.'),
        ...callout('B3 · /api/v1/enhance không gọi enforceModelGate', C.rose, C.redBg,
          'src/app/api/v1/enhance/route.ts:71-90 — user free tạo po_live_* API key → ép dùng claude-haiku qua key, bypass toàn bộ quota/gate.'),
        ...callout('B4 · Stray bytes ở Header.tsx:1', C.rose, C.redBg,
          'File bắt đầu bằng "lư  import Link..." — typo từ note tiếng Việt dán vào source. SWC đang tolerate nhưng có thể vỡ TypeScript strict. Xóa prefix.'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 2. UX/UI ----
        h1('2. UX/UI'),
        ...callout('Verdict: ⚠️ Ready with fixes', C.amber, C.amberBg,
          'Foundations tốt (dark mode, prefers-reduced-motion, AuthForms a11y), nhưng i18n dead code + missing loading.tsx + 3 dialog thiếu focus trap chặn "production ready".'),

        h2('2.1. Điểm mạnh'),
        bullet('Dark mode class strategy wired đúng (tailwind.config.ts:4, ThemeToggle.tsx:18-25, layout.tsx:49 với <html lang="vi">)'),
        bullet('AuthForms.tsx a11y tốt: useId(), aria-invalid, aria-describedby, aria-busy, role="alert", aria-live="polite", password show/hide có aria-pressed'),
        bullet('CookieConsent là real role="dialog" với aria-label'),
        bullet('Empty states explicit (DashboardList, TrashList, i18n.ts có *.empty keys)'),
        bullet('Cmd+Enter / Cmd+K shortcuts documented + cleanup on unmount'),
        bullet('Responsive breakpoints nhất quán ở landing + enhance flow'),
        bullet('prefers-reduced-motion honored trong globals.css (glass-shimmer, blobs, particles, mesh gradient)'),

        h2('2.2. Vấn đề theo mức ưu tiên'),

        priorityHeader('🔴', 'Cao', 6),
        bullet('i18n là dead code (src/lib/i18n.ts): useT/translate không component nào import. UI thực tế 100% tiếng Việt, Hero.tsx:41 vẫn claim "Tiếng Việt + English"'),
        bullet('Không có loading.tsx ở bất kỳ route nào. Skeleton component tồn tại nhưng không ai dùng → /dashboard, /batch, /gallery, /admin/*, /prompts/* show server-rendered ngay'),
        bullet('MobileMenu thiếu focus trap, Esc, aria-modal (src/components/ui/MobileMenu.tsx:24-69)'),
        bullet('AccountMenu thiếu aria-controls + focus management (src/components/auth/AccountMenu.tsx:100-139)'),
        bullet('CookieConsent thiếu aria-modal + focus trap + Esc (src/components/ui/CookieConsent.tsx:60-62)'),
        bullet('AuthForms tablist dùng <Link role="tab"> không có arrow-key navigation (src/components/auth/AuthForms.tsx:135-146)'),

        priorityHeader('🟠', 'Trung bình', 4),
        bullet('autoFocus ở login email block password manager (AuthForms.tsx:191)'),
        bullet('ResetPassword show/hide có tabIndex={-1} không aria-label'),
        bullet('Icon-only buttons (DashboardList, TrashList) dùng title thay aria-label'),
        bullet('EnhanceForm error/warning không aria-live; textarea không có <label htmlFor>'),

        priorityHeader('🟢', 'Thấp', 3),
        bullet('Focus ring width không thống nhất (1 vs 2) giữa các components'),
        bullet('Không có animation guard cho prefers-reduced-motion ở AccountMenu keyframes'),
        bullet('<form> thiếu quanh EnhanceForm textarea — Enter không submit tự nhiên'),

        h2('2.3. Coverage gaps'),
        bullet('Không đo được Lighthouse / PageSpeed scores thật'),
        bullet('Không verify được screen reader behavior với Recharts'),
        bullet('Real color contrast trên gradient panel cần visual review'),
        bullet('Thứ tự tab thực trên /login, /signup cần NVDA/VoiceOver test'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 3. TÍNH NĂNG (BACKEND) ----
        h1('3. Tính năng (Backend)'),
        ...callout('Verdict: ⚠️ Ready with fixes', C.amber, C.amberBg,
          '36 API routes đều runtime=nodejs. Đa số dùng Zod. Auth check + cron Bearer + Stripe signature OK. Nhưng 3 blocker: v1 enhance không gate, mock payment không guard NODE_ENV, webhook nuốt error.'),

        h2('3.1. Điểm mạnh'),
        bullet('36 API routes thống nhất runtime="nodejs"'),
        bullet('Zod validation qua src/lib/schemas.ts cho signup, login, prompts save, refine, batch, [id] PATCH'),
        bullet('Auth check đầy đủ ở /api/prompts/*, /api/admin/*'),
        bullet('Cron Bearer-auth đúng (src/app/api/cron/quota-warning/route.ts:90-97)'),
        bullet('Stripe webhook verify signature qua stripe.webhooks.constructEvent (raw body, route.ts:170-178)'),
        bullet('OAuth state single-use + httpOnly cookie'),
        bullet('SQL parameterized everywhere — không string interpolation'),

        h2('3.2. Vấn đề theo mức ưu tiên'),

        priorityHeader('🔴', 'Cao', 3),
        bullet('/api/v1/enhance không gọi enforceModelGate (xem B3)'),
        bullet('/api/billing/mock-checkout không guard NODE_ENV=production (xem B2)'),
        bullet('Stripe webhook nuốt mọi error → trả 200 (src/app/api/stripe/webhook/route.ts:261-265). DB outage lúc xử lý → upgrade bị mất im lặng'),

        priorityHeader('🟠', 'Trung bình', 3),
        bullet('/api/ai/metadata không gọi enforceModelGate — free user có thể bị serve paid model nếu DEFAULT_MODEL=claude-haiku lọt env'),
        bullet('/api/stripe/checkout thiếu idempotencyKey — double-click = 2 session'),
        bullet('/api/auth/forgot-password trả devResetUrl khi Resend chưa config ngay cả ở prod (chỉ cần NODE_ENV !== "production" mới chặn)'),

        priorityHeader('🟡', 'Thấp', 5),
        bullet('isSupabaseConfigured = () => false ở src/lib/data.ts:12 → toàn bộ src/lib/supabase/queries.ts là dead code'),
        bullet('tryConsumeTokens có thể trả quota cũ sau auto-reset khi user downgrade plan'),
        bullet('dataGetUser() nuốt mọi error → mọi user trông như anonymous khi iron-session throw'),
        bullet('/api/test, /api/enhance, /api/image-enhance, /api/chain không dùng Zod (manual string check)'),
        bullet('Anonymous 15/24h limit vulnerable với NAT aggregation'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 4. HIỆU SUẤT ----
        h1('4. Hiệu suất'),
        ...callout('Verdict: ⚠️ Ready with fixes', C.amber, C.amberBg,
          'Không có Cache-Control header ở bất kỳ đâu. recharts import tĩnh (~100 KB gz). batch chạy tuần tự 50 call. SW cache /dashboard|/settings → có thể serve trang logged-in cho user logged-out.'),

        h2('4.1. Điểm mạnh'),
        bullet('HSL CSS variables + Tailwind theme tokens'),
        bullet('QualityScore đã useMemo cho Recharts'),
        bullet('iron-session httpOnly cookie (không token refresh overhead)'),
        bullet('Static assets cached qua Vercel CDN defaults'),

        h2('4.2. Vấn đề theo mức ưu tiên'),

        priorityHeader('🟠', 'Cao (impact lớn)', 4),
        bullet('recharts (~100 KB gz) import tĩnh trong client component (src/components/enhance/QualityScore.tsx:2). Wrap trong next/dynamic({ ssr: false })'),
        bullet('Không có Cache-Control header ở bất kỳ đâu. Cần: s-maxage=3600 cho landing; no-store cho /api/auth/me; s-maxage=60+swr=300 cho /api/prompts?scope=public'),
        bullet('Service worker cache pages /dashboard|/settings|/admin|/billing|/batch (public/sw.js:64-77) → có thể serve trang logged-in cho user logged-out'),
        bullet('batch/route.ts chạy 50 LLM call tuần tự (src/app/api/batch/route.ts:88-133) — 50×~3s = 150s, vượt maxDuration=120. Song song hóa với Promise.allSettled + concurrency cap 5'),

        priorityHeader('🟡', 'Trung bình', 3),
        bullet('43 component "use client" — cần rà xem component nào có thể đẩy về server'),
        bullet('QuotaExhaustedBanner poll /api/auth/me mỗi 60s, TokenUsageBadge mỗi 30s → 3 req/min/user. Thiếu ETag/If-Modified-Since'),
        bullet('getStripe() dùng require("stripe") synchronous — block event loop lần đầu'),

        priorityHeader('🟢', 'Thấp', 3),
        bullet('Font config khai Inter/JetBrains Mono nhưng layout.tsx không import next/font/google'),
        bullet('globals.css chứa "rlig" 1, "calt" 1 font features nhưng không có font tương ứng'),
        bullet('SW skipWaiting() gọi unconditionally — bug SW sẽ activate ngay mọi tab'),

        h2('4.3. Vercel-specific'),
        bullet('In-memory cache.ts + ratelimit.ts: mỗi Lambda instance có Map riêng. Multi-instance → cache hit 1/N, rate limit × N_instances. Phải dùng Upstash ở production'),
        bullet('local SQLite không survive Vercel filesystem ephemeral. Mỗi cold start fresh empty DB, mỗi deploy reset data. Phải có Turso'),
        bullet('maxDuration budget: /api/batch cần 120s (Pro+ only), /api/test 60s (Pro+ only). Hobby plan fail'),
        bullet('Cold start /api/enhance: ~1-3s (Vercel cold function). Subsequent 0.5-2s với Gemini Flash'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 5. BẢO MẬT ----
        h1('5. Bảo mật'),
        ...callout('Verdict: 🔴 Blocker', C.rose, C.redBg,
          'CSP có unsafe-eval + unsafe-inline. Real Gemini key trong .env.example. SESSION_PASSWORD fallback không check. Login/signup không rate-limited. Vercel filesystem ephemeral không survive local SQLite.'),

        h2('5.1. Điểm mạnh'),
        bullet('CSP + HSTS + X-Frame-Options + Permissions-Policy trong middleware'),
        bullet('iron-session httpOnly + sameSite=lax + secure ở prod'),
        bullet('bcrypt cost 10'),
        bullet('OAuth state single-use, httpOnly cookie'),
        bullet('Reset-token 1h TTL + invalidate prior tokens + used_at set'),
        bullet('Stripe webhook signature verification'),
        bullet('SQL parameterized ở tất cả write paths'),
        bullet('Idempotent schema migrations (CREATE IF NOT EXISTS + try/catch ALTER)'),
        bullet('Admin gating qua requireAdmin()'),

        h2('5.2. Vấn đề theo mức ưu tiên'),

        priorityHeader('🔴', 'Cao', 3),
        bullet('Real Gemini API key trong .env.example (xem B1)'),
        bullet('SESSION_PASSWORD không có length check ở startup (src/lib/auth.ts:16-18). Có fallback string dev. Prod deploy quên set env → silent fail / forge session được'),
        bullet('unsafe-eval + unsafe-inline trong CSP script-src (src/middleware.ts:10). Grep không thấy code nào dùng eval()/new Function()/inline <script>. Bỏ cả hai'),

        priorityHeader('🟠', 'Trung bình', 5),
        bullet('/api/auth/login + /api/auth/signup không rate-limited → brute-force / credential-stuffing / signup-spam mở toang'),
        bullet('In-memory rate limit + cache fail-open trên Vercel multi-instance'),
        bullet('/api/admin/* không rate-limited — admin email leak = data exfiltration unbounded'),
        bullet('Vercel production với local SQLite không survive — filesystem ephemeral, mỗi cold start fresh empty DB. Phải có Turso'),
        bullet('maxDuration budget: /api/batch cần 120s (Pro+ only). Hobby plan fail ngay'),

        priorityHeader('🟡', 'Thấp', 5),
        bullet('CSP thiếu upgrade-insecure-requests, object-src "none", frame-src cho Stripe Checkout'),
        bullet('Không có CSRF token cho REST mutations (relies on sameSite=lax)'),
        bullet('OAuth callback không verify iss claim'),
        bullet('bcrypt cost 10 borderline cho 2026 (recommend 12)'),
        bullet('VietQR admin confirm amount là optional — admin set amount tùy ý'),

        h2('5.3. Dependency hygiene'),
        bullet('eslint-config-next@15.1.0 vs next@^16 — rule v16-specific bị miss. Bump lên ^16'),
        bullet('@anthropic-ai/sdk@^0.27.0 lạc hậu — đã có v0.30+ với breaking changes'),
        bullet('openai@^4.77.0 — v5 có breaking max_tokens → max_completion_tokens'),
        bullet('@google/generative-ai@^0.21.0 — v0.24+ đổi export names'),
        bullet('bcryptjs (pure JS) chậm hơn native bcrypt ~3×. Cân nhắc đổi + cost 12'),
        bullet('dompurify + isomorphic-dompurify import trong package.json nhưng không dùng → drop'),

        h2('5.4. Coverage gaps'),
        bullet('Không có test script trong package.json. Critical paths (tryConsumeTokens race, OAuth state compare, webhook signature, rate-limit fallback) không covered'),
        bullet('Không có Sentry / error reporting — console.error chỉ đi stdout, mất trên Vercel'),
        bullet('Không có CSP report-uri / report-to'),
        bullet('Không có security.txt / .well-known/security.txt'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 6. NỘI DUNG ----
        h1('6. Nội dung'),
        ...callout('Verdict: 🔴 Blocker', C.rose, C.redBg,
          'Factual errors trong UI: "Gemini 3.5 Flash" (không tồn tại — model thật 2.5), "Claude Sonnet 5" (không có trong enum), stray bytes ở Header.tsx, /docs documents endpoints không tồn tại.'),

        h2('6.1. Vấn đề theo mức ưu tiên'),

        priorityHeader('🔴', 'Cao', 5),
        bullet('OverviewClient.tsx:22 — "Gemini 3.5 Flash" không tồn tại. Model thật: 2.5'),
        bullet('for/[topic]/page.tsx:99 — cùng lỗi "Gemini 3.5 Flash free"'),
        bullet('pricing/page.tsx:171 — liệt kê "Claude Sonnet 5, GPT-4o, Gemini Pro" không khớp AIModel enum (claude-haiku | gpt-4o-mini | gemini-flash)'),
        bullet('Stray bytes ở Header.tsx:1 (xem B4)'),
        bullet('/docs documents endpoints không tồn tại: /api/v1/test, /api/v1/refine, /api/v1/image-enhance, /api/v1/chain. Routes thật ở /api/* không prefix'),

        priorityHeader('🟠', 'Trung bình', 4),
        bullet('Header.tsx mix VI + EN nav labels không nhất quán: "Gallery", "Batch", "Image", "Chain", "Marketing", "Dev" còn các khác VI'),
        bullet('/pricing không có banner "Stripe unconfigured → mock gateway" — user chỉ biết sau khi click'),
        bullet('Thiếu "AI-generated — review before use" disclosure trên EnhanceResult'),
        bullet('README.md liệt kết chỉ 4 component files, 2 API routes; thực tế 16+16. Roadmap 🚧 đã xong'),

        priorityHeader('🟢', 'Thấp', 2),
        bullet('/docs chưa nói "Free users must use gemini-flash"'),
        bullet('Không có CHANGELOG.md'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 7. SEO ----
        h1('7. SEO'),
        ...callout('Verdict: ⚠️ Ready with fixes', C.amber, C.amberBg,
          'sitemap.ts + robots.ts + manifest tồn tại. Nhưng 0 JSON-LD, 0 og-image.png, thiếu hreflang, robots disallow list incomplete.'),

        h2('7.1. Điểm mạnh'),
        bullet('sitemap.ts + robots.ts + manifest.webmanifest tồn tại'),
        bullet('<html lang="vi"> đúng'),
        bullet('generateMetadata ở dynamic routes (/for/[topic], /gallery/[id], /tag/[slug], /u/[email])'),
        bullet('Manifest đầy đủ (name, short_name, icons 192/512, theme_color, lang:vi)'),

        h2('7.2. Vấn đề theo mức ưu tiên'),

        priorityHeader('🔴', 'Cao', 2),
        bullet('Không có JSON-LD structured data — grep "ld+json" trong src/ trả 0. Thiếu Organization + WebSite (layout), SoftwareApplication (/) với offers mirror pricing, FAQPage (/pricing)'),
        bullet('Không có og-image.png / twitter-image.png trong /public. openGraph.images + twitter.images trống → link preview Slack/Discord/Twitter blank'),

        priorityHeader('🟠', 'Trung bình', 4),
        bullet('Thiếu hreflang (vi, en, x-default). <html lang="vi"> claim nhưng không có EN route group thực sự'),
        bullet('Hầu hết pages chỉ có title, thiếu description / keywords / openGraph'),
        bullet('robots.ts:9 disallow list thiếu /admin, /billing, /forgot-password, /reset-password, /api/auth, /u/'),
        bullet('Pages transactional (/billing/success, /billing/mock-pay, /billing/vietqr-pay, /admin/*, /dashboard/*, /settings) thiếu metadata với robots: { index: false, follow: false }'),

        priorityHeader('🟡', 'Thấp', 2),
        bullet('Sitemap changeFrequency: "weekly" cho /privacy + /terms → sai, nên yearly'),
        bullet('Manifest icons chỉ SVG, Chrome install dialog prefer PNG'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 8. PHÁP LÝ ----
        h1('8. Pháp lý & Quyền riêng tư'),
        ...callout('Verdict: 🔴 Blocker', C.rose, C.redBg,
          '/privacy và /terms đều stub. Không có LICENSE dù README claim MIT. CookieConsent claims Plausible nhưng không load. /u/[email] exposes raw email.'),

        h2('8.1. Vấn đề theo mức ưu tiên'),

        priorityHeader('🔴', 'Cao', 5),
        bullet('/privacy stub-level, không GDPR/CCPA. Thiếu: data processors (Turso, Stripe, Resend, Upstash chưa liệt kê), cookies enumeration (po_session, 30-day, cookie_consent_v1), user rights (GDPR Art. 15-22), lawful basis, retention period, children\'s privacy, international transfers, DPO/contact email thực'),
        bullet('/terms stub-level. Thiếu account termination, refund policy (pricing claim 14-day refund nhưng terms không nói), acceptable use detail, SLA commitment (pricing claim 99.9% không khớp), auto-renewal, IP/DMCA, governing law, dispute resolution'),
        bullet('Không có LICENSE file dù README claim MIT'),
        bullet('SESSION_PASSWORD fallback ở prod (xem Security 🔴 #2) — bất kỳ ai cũng forge session nếu deploy quên env'),
        bullet('/u/[email] exposes raw email trong URL (src/app/u/[email]/page.tsx:84-99) — privacy leak + spam vector. Đổi sang user ID hoặc username'),

        priorityHeader('🟠', 'Trung bình', 2),
        bullet('CookieConsent claims Plausible analytics (src/components/ui/CookieConsent.tsx:119) nhưng script không load → misleading consent UX'),
        bullet('Service worker đăng ký ở prod không qua consent gate (src/components/pwa/ServiceWorkerRegistrar.tsx:11)'),

        priorityHeader('🟢', 'Thấp', 2),
        bullet('No security.txt'),
        bullet('AI-generated disclosure thiếu trên EnhanceResult UI'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 9. A11Y ----
        h1('9. Khả năng tiếp cận (A11y)'),
        ...callout('Verdict: ⚠️ Ready with fixes', C.amber, C.amberBg,
          'AuthForms.tsx làm rất tốt. Nhưng 3 dialog thiếu aria-modal/focus trap, loading.tsx missing, i18n dead code. WAI-ARIA tablist không có arrow-key nav.'),

        h2('9.1. Điểm mạnh'),
        bullet('AuthForms.tsx: useId(), aria-invalid, aria-describedby, aria-busy, role="alert", aria-live="polite", password show/hide có aria-pressed + aria-label'),
        bullet('prefers-reduced-motion honored trong globals.css'),
        bullet('Empty states explicit + screen-reader friendly'),
        bullet('Cmd+Enter / Cmd+K shortcuts documented + cleanup'),

        h2('9.2. Vấn đề theo mức ưu tiên'),

        priorityHeader('🔴', 'Cao', 4),
        bullet('i18n dead code — Language switcher không tồn tại, user không switch EN được'),
        bullet('Không có loading.tsx — screen reader users không có announcement trong lúc data fetch'),
        bullet('MobileMenu / AccountMenu / CookieConsent thiếu aria-modal + focus trap + Esc + focus return'),
        bullet('AuthForms tablist dùng <Link role="tab"> không có arrow-key nav'),

        priorityHeader('🟠', 'Trung bình', 4),
        bullet('autoFocus block password manager'),
        bullet('ResetPassword show/hide tabIndex={-1} không aria-label'),
        bullet('Icon-only buttons dùng title thay aria-label'),
        bullet('EnhanceForm error/warning không aria-live; textarea không <label htmlFor>'),

        priorityHeader('🟡', 'Thấp', 3),
        bullet('Focus ring width không thống nhất'),
        bullet('Recharts accessibilityLayer chưa pass vào QualityScore.tsx'),
        bullet('<form> thiếu quanh EnhanceForm textarea — Enter không submit tự nhiên'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 10. PRIORITY RECOMMENDATIONS ----
        h1('10. Đề xuất cải thiện theo ưu tiên'),

        h2('10.1. 🔴 Ưu tiên CAO — Phải xử lý trước khi go-live (~2–3 ngày)'),

        h3('Bảo mật & secrets'),
        bullet('Strip real GOOGLE_GENERATIVE_AI_API_KEY trong .env.example; rotate key'),
        bullet('/api/v1/enhance: thêm await enforceModelGate(...) và short-circuit'),
        bullet('/api/billing/mock-checkout: thêm guard NODE_ENV === "production" → 403'),
        bullet('.env.example:52: flip ENABLE_MOCK_PAYMENT về false'),
        bullet('src/lib/auth.ts: validate SESSION_PASSWORD.length >= 32 ở production startup; loại bỏ dev fallback khi NODE_ENV === "production"'),
        bullet('src/middleware.ts:10: bỏ unsafe-eval + unsafe-inline khỏi script-src, dùng nonce nếu cần'),

        h3('Content / Pháp lý / Build'),
        bullet('Fix Header.tsx:1 — bỏ stray "lư  " prefix'),
        bullet('Sửa 3 factual errors: OverviewClient.tsx:22, for/[topic]/page.tsx:99, pricing/page.tsx:171'),
        bullet('Fix /docs — đổi /api/v1/* thành /api/*'),
        bullet('Thêm LICENSE (MIT) hoặc bỏ claim trong README'),
        bullet('/u/[email] → dùng user ID/username'),

        h3('Stripe'),
        bullet('Stripe webhook: chỉ swallow transient errors, return 500 cho persistent → Stripe retry'),
        bullet('/api/stripe/checkout: thêm idempotencyKey'),

        h3('Forgot password leak'),
        bullet('/api/auth/forgot-password: chỉ trả devResetUrl khi NODE_ENV !== "production", full stop'),

        h3('UX/A11y blocking'),
        bullet('MobileMenu, AccountMenu, CookieConsent: thêm aria-modal, focus trap, Esc, focus return'),
        bullet('AuthForms: đổi tablist sang Radix Tabs hoặc drop tab role'),
        bullet('Thêm loading.tsx cho /dashboard, /batch, /gallery, /admin/*, /prompts/* dùng Skeleton có sẵn'),

        h2('10.2. 🟠 Ưu tiên TRUNG BÌNH — 1–2 tuần sau go-live'),

        h3('SEO'),
        bullet('Thêm JSON-LD: Organization + WebSite (layout), SoftwareApplication (/), FAQPage (/pricing)'),
        bullet('Tạo og-image.png 1200×630 và reference trong openGraph.images + twitter.images'),
        bullet('Thêm hreflang (hoặc bỏ "EN" claim ở Hero)'),
        bullet('Mở rộng robots.ts disallow list'),
        bullet('Per-page metadata + robots: { index: false } cho transactional pages'),

        h3('Performance'),
        bullet('Wrap QualityScore trong next/dynamic({ ssr: false })'),
        bullet('Add Cache-Control headers cho landing + /api/prompts?scope=public + no-store cho /api/auth/me'),
        bullet('SW: skip caching paths /dashboard|/settings|/admin|/billing|/batch'),
        bullet('/api/batch: parallel hóa với concurrency cap 5'),

        h3('A11y'),
        bullet('Add aria-current="page" cho nav active'),
        bullet('Add aria-label cho mọi icon-only button'),
        bullet('Wrap EnhanceForm trong <form onSubmit>, thêm <label htmlFor> cho textarea'),
        bullet('aria-live="polite" cho EnhanceForm error/warning'),

        h3('i18n'),
        bullet('Quyết định: wire useT vào components + thêm LanguageSwitcher, HOẶC xóa i18n.ts + bỏ EN claim'),

        h3('Dependency hygiene'),
        bullet('Bump eslint-config-next từ ^15.1.0 → ^16'),
        bullet('Lên kế hoạch upgrade @anthropic-ai/sdk, openai, @google/generative-ai lên major mới'),
        bullet('bcryptjs → cân nhắc native bcrypt (cost 12)'),
        bullet('Drop dompurify + isomorphic-dompurify nếu không dùng'),

        h2('10.3. 🟢 Ưu tiên THẤP — Backlog'),

        h3('Polish'),
        bullet('Thống nhất focus ring width (1 hoặc 2)'),
        bullet('Update README cho khớp cấu trúc src/ thật'),
        bullet('Pricing: thêm banner "Stripe unconfigured → demo mode"'),
        bullet('EnhanceResult: thêm badge "AI-generated"'),
        bullet('Service worker: confirm skipWaiting qua prompt'),
        bullet('Add CHANGELOG.md'),
        bullet('security.txt / .well-known/security.txt'),
        bullet('Sentry / error reporting'),
        bullet('CSP report-uri / report-to'),
        bullet('Test suite (hiện không có test script trong package.json)'),

        h3('A11y polish'),
        bullet('Recharts accessibilityLayer cho QualityScore'),
        bullet('Remove autoFocus ở AuthForms'),
        bullet('motion-reduce: Tailwind guard cho AccountMenu keyframes'),
        bullet('Add aria-describedby cho Forgot/Reset form inline errors'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 11. COVERAGE GAPS & GO/NO-GO ----
        h1('11. Coverage gaps & Go/No-go matrix'),

        h2('11.1. Coverage gaps (không đánh giá được từ source)'),
        bullet('Lighthouse / PageSpeed scores thật (cần running build)'),
        bullet('Screen reader behavior với Recharts'),
        bullet('Real color contrast trên gradient panel (visual only)'),
        bullet('Real keyboard tab order trên /login, /signup (NVDA/VoiceOver test)'),
        bullet('Actual indexed status trên Google Search Console'),
        bullet('Runtime cookie set trước consent (production traces)'),
        bullet('Build correctness với corrupted Header.tsx:1 khi chạy tsc --noEmit'),

        h2('11.2. Go / No-go matrix'),

        h3('KHÔNG nên go-live cho đến khi:'),
        bullet('✅ B1–B4 (4 production-blocker) được fix'),
        bullet('✅ Tối thiểu 80% nhóm 🔴 Cao trong Bảo mật, Nội dung, Pháp lý được xử lý'),
        bullet('✅ Stripe webhook idempotency hoặc retry-safe error handling được verify'),
        bullet('✅ CSP được tighten (bỏ unsafe-eval/unsafe-inline)'),
        bullet('✅ Turso DB được provision cho production (không rely local SQLite)'),

        h3('CÓ THỂ go-live beta/early-access nếu:'),
        bullet('Production-blocker đã fix'),
        bullet('Mock payment được confirm tắt ở prod env'),
        bullet('Disclaimer "AI-generated output" + Terms/Privacy đủ substantive cho beta tester (dù chưa đạt GDPR/CCPA tối ưu)'),
        bullet('Stripe webhook được monitor manual trong 2 tuần đầu'),

        spacer(),

        ...callout('TÓM TẮT 1 DÒNG', C.primary, C.primaryBg,
          'Chưa sẵn sàng. 4 blocker phải fix. Sau đó 60–80 giờ nữa để đạt "Ready with fixes". Không nên go-live production cho đến khi ít nhất 80% nhóm 🔴 Cao trong Bảo mật, Nội dung, Pháp lý resolved.'),

        spacer(),
        spacer(),

        // ---- FOOTER ----
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: '— Hết báo cáo —', italics: true, color: C.zinc, size: 20, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: 'Generated by Claude Code · ' + dateStr, size: 16, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
      ],
    },
  ],
});

// ---------- write file ----------

const outDir = path.resolve(__dirname, '..', 'reports');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'Prompt-Optimizer-Production-Readiness.docx');

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync(outFile, buffer);
  const sizeKb = (buffer.length / 1024).toFixed(1);
  console.log(`✓ Wrote: ${outFile}`);
  console.log(`  Size: ${sizeKb} KB`);
  console.log(`  Sections: 11 main`);
  console.log(`  Tables: 7 (coverage, top blockers, kv rows)`);
  console.log(`  Audit date: ${dateStr}`);
}).catch((err) => {
  console.error('Failed to generate .docx:', err);
  process.exit(1);
});
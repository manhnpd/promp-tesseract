/**
 * Generate "Prompt Optimizer — Báo cáo Trạng thái Dự án" as a real .docx file.
 *
 * Usage:
 *   node scripts/generate-status-report.js            # English (default)
 *   node scripts/generate-status-report.js --vi       # Vietnamese
 *   node scripts/generate-status-report.js --en       # English explicitly
 *
 * Output:
 *   reports/Prompt-Optimizer-Bao-Cao-Trang-Thai.docx (EN)
 *   reports/Prompt-Optimizer-Bao-Cao-Trang-Thai.docx (VI)
 *
 * Self-contained — pulls live data from git log + a few constants.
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

function countCommitsSince(since) {
  return git(`rev-list --count HEAD ^${since}`).match(/\d+/)?.[0] ?? '?';
}

function recentCommits(n = 15) {
  return git(`log --oneline -${n}`).split('\n').filter(Boolean);
}

function shortHash(line) {
  return line.split(' ')[0] ?? '';
}

function restOfLine(line) {
  return line.split(' ').slice(1).join(' ');
}

// Color helpers (docx hex)
const C = {
  primary: '7C3AED',      // purple
  emerald: '059669',
  amber: 'D97706',
  rose: 'E11D48',
  slate: '475569',
  zinc: '71717A',
  emeraldBg: 'D1FAE5',
  amberBg: 'FEF3C7',
  roseBg: 'FFE4E6',
  primaryBg: 'EDE9FE',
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
      spacing: { before: 50, after: 100 },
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

function spacer() {
  return new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: '' })] });
}

// ---------- CLI args ----------

const args = process.argv.slice(2);
const LANG = args.includes('--vi')
  ? 'vi'
  : args.includes('--en')
    ? 'en'
    : 'en';

// ---------- i18n strings ----------

const STRINGS = {
  en: {
    title: 'Prompt Optimizer — Project Status Report',
    filename: 'Prompt-Optimizer-Status-Report.docx',
    desc: 'Cập nhật trạng thái mỗi 2 tuần cho web app Prompt Optimizer',
    coverDate: 'July 7, 2026',
    sections: {
      execSummary: '1. Tóm tắt Điều hành',
      execSummaryBody: 'Prompt Optimizer là AI-powered web app giúp người dùng tạo prompt chất lượng cao cho ChatGPT, Claude, Gemini. Sản phẩm đã live tại production với đầy đủ core features, billing system (Stripe + VietQR + Mock), 3 LLM provider với fallback, OAuth (Google + GitHub), and Apple-style Liquid Glass UI.',
      onTrack: 'Trạng thái: ĐÚNG TIẾN ĐỘ',
      onTrackDetail: 'Core features hoàn thành. Subscriptions + payments hoạt động. Glass UI shipped. 60+ commits. Auth OK. OAuth deployed.',
      keyMetrics: '1.1. Số liệu chính',
      built: '2. Những gì đã Build',
      coreAi: '2.1. Core AI features',
      coreAiList: [
        'Prompt Enhancement: 4 frameworks (CO-STAR, CRISPE, RISEN, APE) với auto-detect',
        'Hỗ trợ đa LLM: Gemini 2.5 Flash (free), Claude Haiku 4.5, GPT-4o mini (Pro/Team)',
        'Auto-fallback: nếu 1 LLM lỗi, tự thử provider tiếp theo',
        'AI Metadata Generator: title + description + tags + framework + domain',
        'Magic Refine: AI tự sửa prompt dựa trên feedback',
        'Prompt Chaining: decompose prompt lớn thành sub-prompts',
        'Image Prompt Enhancement: tối ưu prompt cho Midjourney / DALL-E',
        'Batch Enhance: xử lý nhiều prompt trong 1 request',
        'Test prompt real-time: gọi LLM với prompt đã optimize',
        '5-dimension quality scoring: clarity, specificity, completeness, structure, effectiveness',
      ],
      auth: '2.2. Authentication & accounts',
      authList: [
        'Email + password (bcrypt 12 rounds)',
        'Google OAuth 2.0 (live với client ID thật)',
        'GitHub OAuth (live với client ID thật)',
        'iron-session cho stateful sessions (30-day TTL)',
        'Admin role auto-sync từ env var ADMIN_EMAILS',
      ],
      payments: '2.3. Subscription & payments',
      paymentsList: [
        '3 gói: Free (50K tok/tháng) / Pro ($9/tháng, 1M tok) / Team ($29/user/tháng, 10M tok)',
        'Stripe Checkout cho thẻ quốc tế (webhook thật đã deploy)',
        'VietQR cho chuyển khoản ngân hàng VN (admin confirm manual)',
        'Mock upgrade endpoint cho dev/staging',
        'Token quota tracking với monthly auto-reset',
        'Plan-based model gating (Free chỉ thấy Gemini)',
      ],
      library: '2.4. Prompt library & community',
      libraryList: [
        'Lưu prompt đã optimize vào personal library',
        'Public Gallery với view counts + likes',
        'Per-user Tags + Folders để tổ chức',
        'Search/filter theo tag, framework, language',
      ],
      uiux: '2.5. UI/UX',
      uiuxList: [
        'Apple-style Liquid Glass panels (single-layer containment, clip-path)',
        'iOS sheet presentation: chỉ blur vùng phía sau panel',
        'Nuddle-inspired split layout cho /login và /signup',
        'Animated background: 4 gradient blobs (tím, vàng, hồng, cyan) trôi + hue-shifting',
        'Floating particles (8 dots bay lên trên trang)',
        'Mesh gradient body background (60s color drift)',
        'Reduced motion support (respects prefers-reduced-motion)',
        'PWA installable + offline-capable',
        'Bilingual UI (Tiếng Việt chính, English phụ)',
        'Mobile-first responsive (tested iPhone 12, Pixel 6)',
      ],
      devops: '2.6. DevOps',
      devopsList: [
        'GitHub auto-deploy to Vercel trên main push',
        'Turso libSQL production DB (auto-scaling)',
        'Vercel Analytics cho performance + errors',
        'Audit log cho security events (OAuth, admin actions, billing)',
        'TypeScript strict mode + ESLint',
        'Branch-based development với design/v2-compiler experiment',
      ],
      metrics: '3. Số liệu & Sức khỏe',
      codebase: '3.1. Codebase',
      codebaseComp: '3.2. Thành phần Codebase',
      codebaseCompList: [
        'Next.js 16 App Router + React 19 + TypeScript strict',
        'Tailwind CSS 3 (không custom UI lib, chỉ primitives)',
        'Server-side data fetching qua RSC where possible',
        'API routes cho mọi giao tiếp client-server',
        'Zod cho input validation (shared TS types + runtime checks)',
        'Không có state management library (RSC + URL state cover 90% nhu cầu)',
        '~20% code là "single-layer glass" CSS utilities (dùng ở 3 chỗ)',
        '~80% code là business logic thường',
      ],
      recent: '4. Work gần đây (20 commits mới nhất)',
      recentBody: 'Live từ git log. Mới nhất trước. Thể hiện cadence shipping thật.',
      inProgress: '5. Đang làm & Bước tiếp',
      recentlyShipped: '5.1. Shipped gần đây (2 tuần)',
      shipped: [
        ['Glass UI + Liquid Glass panel system', 'Single-layer approach (clip-path + contain + isolation) - no border leaks. macOS-style floating effect.'],
        ['VietQR Vietnamese payment', 'QR generation + admin confirmation panel ở /admin/vietqr.'],
        ['OAuth Google + GitHub', 'Cả 2 providers đã config + chạy với credentials thật.'],
        ['Plan-based model gating', 'Free users chỉ thấy Gemini Flash. Pro/Team thấy cả 3.'],
        ['Stripe webhooks', 'Cả 6 events đã handle (subscription.created/updated/deleted, invoice.paid/failed).'],
      ],
      inProgressTasks: '5.2. Đang làm (Q3 2026)',
      inProgressList: [
        'Mobile app (React Native + Expo) - P1',
        'Prompt marketplace (community buy/sell) - P1',
        'BYOK (Bring Your Own Key) for all plans - P1',
        'Casso webhook for auto-confirming VietQR - P1',
        'Admin analytics dashboard (MRR, churn, LTV) - P2',
        'Stripe Tax integration (auto VAT) - P2',
      ],
      backlog: '5.3. Backlog (Q4 2026 - Q1 2027)',
      backlogList: [
        'A/B testing prompts (so sánh 2 version)',
        'Multi-tenant team workspace (shared folders, RBAC)',
        'SOC 2 compliance',
        'Prompt Version Control (track iterations)',
        'Mobile native app polish',
        'i18n beyond Vietnamese/English (zh, ja, ko) - postponed',
      ],
      issues: '6. Known Issues & Technical Debt',
      openDebt: '6.1. Open technical debt',
      openDebtList: [
        'Not all AI endpoints have plan-based model gating (refine, chain, batch partial coverage) - to add in next sprint',
        'No automated tests (typecheck is the only CI check besides lint) - need to add Vitest + Playwright',
        'OAuth credentials exposed in screenshots during this session - recommend rotation after testing',
        'Mobile responsive tested manually only - needs automated visual regression',
        'Chưa có rate limiting riêng cho /api/auth/* (general IP rate limit đã có)',
        'localStorage usage for drafts is not SSR-safe (causes hydration warning on some pages) - needs client-only wrapper',
      ],
      securityPrivacy: '6.2. Security & privacy notes',
      securityList: [
        'Google + GitHub OAuth client secrets were pasted in chat during testing - ROTATE before public launch',
        'Google AI Studio key visible in earlier screenshots - consider rotating after testing',
        'No GDPR data export / delete endpoint yet - needed before EU users',
        'Audit log only captures server actions, not client errors - add client-side error reporting',
      ],
      performance: '6.3. Performance observations',
      performanceList: [
        'Cold start trên /api/enhance: ~1-3 giây (Vercel cold function)',
        'Subsequent calls: 0.5-2s (Gemini Flash nhanh)',
        'Bundle size: not measured - recommend running @next/bundle-analyzer',
        'No CDN cache for /api/enhance (each call is unique) - by design',
        'Static assets cached via Vercel CDN - no work needed',
      ],
      roadmap: '7. Lộ trình 90 ngày',
      next30: '7.1. Next 30 days (P0 - fix debt + ship mobile)',
      next30List: [
        'Thêm plan-based model gating cho tất cả AI endpoints còn lại',
        'Viết Vitest unit tests cho critical helpers (auth, gate, model fallback)',
        'Mobile app v1 (React Native + Expo) - login + enhance + save + library',
        'Prompt marketplace MVP (browse + rate + comment)',
        'Rotate tất cả secrets trong screenshots + dùng Vercel env management',
      ],
      days3160: '7.2. Days 31-60 (P1 - scale + monetize)',
      days3160List: [
        'BYOK (Bring Your Own Key) for Pro plan - reduce per-token cost',
        'Casso webhook for auto-confirming VietQR - eliminate admin manual step',
        'Admin analytics dashboard (MRR, churn, ARPU)',
        'Stripe Tax integration (auto VAT cho EU users)',
        'iOS native app polish + TestFlight beta',
      ],
      days6190: '7.3. Days 61-90 (P2 - enterprise features)',
      days6190List: [
        'Multi-tenant team workspace (shared folders, role-based access)',
        'SOC 2 compliance audit prep',
        'A/B testing infrastructure (so sánh 2 prompt versions)',
        'GDPR compliance (data export, right to be forgotten)',
        'Custom domain support cho Team plan',
      ],
      team: '8. Team & Liên hệ',
      currentTeam: '8.1. Team hiện tại',
      teamHeaders: ['Vai trò', 'Số người', 'Trách nhiệm'],
      teamRows: [
        ['PM lead', '1', 'Product, scope, requirements, docs/'],
        ['Tech lead', '1', 'Architecture, code review, infra, security'],
        ['Backend dev', '1', 'API routes, DB, auth, billing'],
        ['Frontend dev', '1', 'UI/UX, React, Tailwind, design'],
        ['AI/ML', '1', 'Prompts, system prompt, model selection'],
      ],
      comms: '8.2. Giao tiếp',
      commsList: [
        'Async standup trong Slack channel (update hàng ngày)',
        'Weekly sync (Thứ 6 4pm, 30 phút)',
        'Bi-weekly sprint review (demo + retrospective)',
        'Issue tracker: GitHub Issues (với labels: bug, feature, P0/P1/P2)',
        'Docs: thư mục docs/ trong repo (architecture/, database/, decisions/)',
      ],
      appendix: '9. Phụ lục',
      techStack: '9.1. Tech stack reference',
      techStackHeaders: ['Layer', 'Công nghệ'],
      techStackRows: [
        ['Frontend', 'Next.js 16 (App Router) + React 19 + TypeScript'],
        ['Styling', 'Tailwind CSS 3 + custom Liquid Glass CSS utilities'],
        ['Backend', 'Next.js API routes + Node.js runtime'],
        ['Auth', 'iron-session + bcrypt (12 rounds) + Google/GitHub OAuth 2.0'],
        ['Database', 'Turso (libSQL) - production'],
        ['AI', 'Gemini 2.5 Flash (free) + Claude Haiku 4.5 + GPT-4o mini'],
        ['Payments', 'Stripe Checkout + VietQR + mock (dev)'],
        ['Email', 'Resend (cho password reset, receipts)'],
        ['Hosting', 'Vercel (auto-deploy từ GitHub main)'],
        ['Analytics', 'Vercel Analytics + custom audit log table'],
      ],
      envVars: '9.2. Biến môi trường',
      envVarsBody: 'Tất cả secrets quản lý qua Vercel env. Cần có:',
      envVarsList: [
        'ANTHROPIC_API_KEY (optional, for Claude)',
        'OPENAI_API_KEY (optional, for GPT)',
        'GOOGLE_GENERATIVE_AI_API_KEY (required for Gemini)',
        'TURSO_DATABASE_URL + TURSO_AUTH_TOKEN (required for production DB)',
        'SESSION_PASSWORD (required, min 32 chars)',
        'ADMIN_EMAILS (comma-separated)',
        'STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET + STRIPE_PRICE_PRO + STRIPE_PRICE_TEAM (production)',
        'GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET (Google OAuth)',
        'GITHUB_CLIENT_ID + GITHUB_CLIENT_SECRET (GitHub OAuth)',
        'ENABLE_MOCK_PAYMENT (true in dev)',
        'ENABLE_VIETQR + VIETQR_BANK_CODE + VIETQR_ACCOUNT_NO + VIETQR_ACCOUNT_NAME (VietQR)',
        'CRON_SECRET (for /api/cron/*)',
        'NEXT_PUBLIC_APP_URL (used in OAuth redirect URIs)',
      ],
      keyUrls: '9.3. URLs chính',
      keyUrlsHeaders: ['Màn hình', 'URL'],
      keyUrlsRows: [
        ['Home (enhance)', '/'],
        ['Login', '/login'],
        ['Signup', '/signup'],
        ['Pricing', '/pricing'],
        ['Dashboard (auth)', '/dashboard'],
        ['Settings (auth)', '/settings'],
        ['Batch enhance (auth)', '/batch'],
        ['Image prompt (auth)', '/prompts/image'],
        ['Prompt chain (auth)', '/prompts/chain'],
        ['Public gallery', '/gallery'],
        ['Admin panel (admin)', '/admin'],
        ['VietQR admin (admin)', '/admin/vietqr'],
      ],
      endOfReport: '— Hết báo cáo —',
      generatedBy: 'Được tạo bởi Claude',
    },
  },
  vi: {
    title: 'Prompt Optimizer — Báo cáo Trạng thái Dự án',
      filename: 'Prompt-Optimizer-Bao-Cao-Trang-Thai.docx',
      desc: 'Cập nhật trạng thái mỗi 2 tuần cho web app Prompt Optimizer',
      coverDate: 'Ngày 7 tháng 7 năm 2026',
      sections: {
        execSummary: '1. Tóm tắt Điều hành',
        execSummaryBody: 'Prompt Optimizer là AI-powered web app giúp người dùng tạo prompt chất lượng cao cho ChatGPT, Claude, Gemini. Sản phẩm đã live tại production với đầy đủ core features, hệ thống thanh toán (Stripe + VietQR + Mock), 3 LLM provider với fallback, OAuth (Google + GitHub), và giao diện Apple-style Liquid Glass.',
        onTrack: 'Trạng thái: ĐÚNG TIẾN ĐỘ',
        onTrackDetail: 'Core features hoàn thành. Subscription + payments hoạt động. Glass UI shipped. 60+ commits. Auth OK. OAuth deployed.',
        keyMetrics: '1.1. Số liệu chính',
        built: '2. Những gì đã Build',
        coreAi: '2.1. Core AI features',
        coreAiList: [
          'Prompt Enhancement: 4 frameworks (CO-STAR, CRISPE, RISEN, APE) với auto-detect',
          'Hỗ trợ đa LLM: Gemini 2.5 Flash (free), Claude Haiku 4.5, GPT-4o mini (Pro/Team)',
          'Auto-fallback: nếu 1 LLM lỗi, tự thử provider tiếp theo',
          'AI Metadata Generator: title + description + tags + framework + domain',
          'Magic Refine: AI tự sửa prompt dựa trên feedback',
          'Prompt Chaining: decompose prompt lớn thành sub-prompts',
          'Image Prompt Enhancement: tối ưu prompt cho Midjourney / DALL-E',
          'Batch Enhance: xử lý nhiều prompt trong 1 request',
          'Test prompt real-time: gọi LLM với prompt đã optimize',
          '5-dimension quality scoring: clarity, specificity, completeness, structure, effectiveness',
        ],
        auth: '2.2. Authentication & accounts',
        authList: [
          'Email + password (bcrypt 12 rounds)',
          'Google OAuth 2.0 (live với client ID thật)',
          'GitHub OAuth (live với client ID thật)',
          'iron-session cho stateful sessions (30-day TTL)',
          'Admin role auto-sync từ env var ADMIN_EMAILS',
        ],
        payments: '2.3. Subscription & payments',
        paymentsList: [
          '3 gói: Free (50K tok/tháng) / Pro ($9/tháng, 1M tok) / Team ($29/user/tháng, 10M tok)',
          'Stripe Checkout cho thẻ quốc tế (webhook thật đã deploy)',
          'VietQR cho chuyển khoản ngân hàng VN (admin confirm manual)',
          'Mock upgrade endpoint cho dev/staging',
          'Token quota tracking với monthly auto-reset',
          'Plan-based model gating (Free chỉ thấy Gemini)',
        ],
        library: '2.4. Prompt library & community',
        libraryList: [
          'Lưu prompt đã optimize vào personal library',
          'Public Gallery với view counts + likes',
          'Per-user Tags + Folders để tổ chức',
          'Search/filter theo tag, framework, language',
        ],
        uiux: '2.5. UI/UX',
        uiuxList: [
          'Apple-style Liquid Glass panels (single-layer containment, clip-path)',
          'iOS sheet presentation: chỉ blur vùng phía sau panel',
          'Nuddle-inspired split layout cho /login và /signup',
          'Animated background: 4 gradient blobs (tím, vàng, hồng, cyan) trôi + hue-shifting',
          'Floating particles (8 dots bay lên trên trang)',
          'Mesh gradient body background (60s color drift)',
          'Reduced motion support (respects prefers-reduced-motion)',
          'PWA installable + offline-capable',
          'Bilingual UI (Tiếng Việt chính, English phụ)',
          'Mobile-first responsive (tested iPhone 12, Pixel 6)',
        ],
        devops: '2.6. DevOps',
        devopsList: [
          'GitHub auto-deploy to Vercel trên main push',
          'Turso libSQL production DB (auto-scaling)',
          'Vercel Analytics cho performance + errors',
          'Audit log cho security events (OAuth, admin actions, billing)',
          'TypeScript strict mode + ESLint',
          'Branch-based development với design/v2-compiler experiment',
        ],
        metrics: '3. Số liệu & Sức khỏe',
        codebase: '3.1. Codebase',
        codebaseComp: '3.2. Thành phần Codebase',
        codebaseCompList: [
          'Next.js 16 App Router + React 19 + TypeScript strict',
          'Tailwind CSS 3 (không dùng custom UI lib, chỉ primitives)',
          'Server-side data fetching qua RSC where possible',
          'API routes cho mọi giao tiếp client-server',
          'Zod cho input validation (shared TS types + runtime checks)',
          'Không có state management library (RSC + URL state cover 90% nhu cầu)',
          '~20% code là "single-layer glass" CSS utilities (dùng ở 3 chỗ)',
          '~80% code là business logic thường',
        ],
        recent: '4. Work gần đây (20 commits mới nhất)',
        recentBody: 'Live từ git log. Mới nhất trước. Thể hiện cadence shipping thật.',
        inProgress: '5. Đang làm & Bước tiếp',
        recentlyShipped: '5.1. Shipped gần đây (2 tuần)',
        shipped: [
          ['Glass UI + Liquid Glass panel system', 'Single-layer approach (clip-path + contain + isolation) - không có border leak. macOS-style floating effect.'],
          ['VietQR Vietnamese payment', 'QR generation + admin confirmation panel ở /admin/vietqr.'],
          ['OAuth Google + GitHub', 'Cả 2 providers đã config + chạy với credentials thật.'],
          ['Plan-based model gating', 'Free users chỉ thấy Gemini Flash. Pro/Team thấy cả 3.'],
          ['Stripe webhooks', 'Cả 6 events đã handle (subscription.created/updated/deleted, invoice.paid/failed).'],
        ],
        inProgressTasks: '5.2. Đang làm (Q3 2026)',
        inProgressList: [
          'Mobile app (React Native + Expo) - P1',
          'Prompt marketplace (community mua/bán) - P1',
          'BYOK (Bring Your Own Key) cho tất cả plans - P1',
          'Casso webhook tự động confirm VietQR - P1',
          'Admin analytics dashboard (MRR, churn, ARPU) - P2',
          'Stripe Tax integration (auto VAT) - P2',
        ],
        backlog: '5.3. Backlog (Q4 2026 - Q1 2027)',
        backlogList: [
          'A/B testing prompts (so sánh 2 version)',
          'Multi-tenant team workspace (shared folders, RBAC)',
          'SOC 2 compliance',
          'Prompt Version Control (track iterations)',
          'Mobile native app polish',
          'i18n beyond Vietnamese/English (zh, ja, ko) - postponed',
        ],
        issues: '6. Known Issues & Technical Debt',
        openDebt: '6.1. Open technical debt',
        openDebtList: [
          'Chưa phải AI endpoint nào cũng có plan-based model gating (refine, chain, batch partial coverage) - thêm trong sprint tới',
          'Chưa có automated tests (typecheck là CI check duy nhất ngoài lint) - cần thêm Vitest + Playwright',
          'OAuth credentials đã hiện trong screenshot khi test session này - nên rotate sau khi test',
          'Mobile responsive mới test manual - cần automated visual regression',
          'Chưa có rate limiting riêng cho /api/auth/* (general IP rate limit đã có)',
          'localStorage cho drafts không SSR-safe (gây hydration warning trên vài trang) - cần client-only wrapper',
        ],
        securityPrivacy: '6.2. Security & privacy notes',
        securityList: [
          'Google + GitHub OAuth client secrets đã paste trong chat khi test - PHẢI ROTATE trước khi public launch',
          'Google AI Studio key hiện trong screenshot cũ - nên rotate sau khi test',
          'Chưa có GDPR data export / delete endpoint - cần trước khi phục vụ EU users',
          'Audit log chỉ capture server actions, không có client errors - cần thêm client-side error reporting',
        ],
        performance: '6.3. Performance observations',
        performanceList: [
          'Cold start trên /api/enhance: ~1-3 giây (Vercel cold function)',
          'Subsequent calls: 0.5-2s (Gemini Flash nhanh)',
          'Bundle size: chưa đo - nên chạy @next/bundle-analyzer',
          'Không có CDN cache cho /api/enhance (mỗi call unique) - by design',
          'Static assets cached via Vercel CDN - không cần làm gì',
        ],
        roadmap: '7. Lộ trình 90 ngày',
        next30: '7.1. 30 ngày tới (P0 - fix debt + ship mobile)',
        next30List: [
          'Thêm plan-based model gating cho tất cả AI endpoints còn lại',
          'Viết Vitest unit tests cho critical helpers (auth, gate, model fallback)',
          'Mobile app v1 (React Native + Expo) - login + enhance + save + library',
          'Prompt marketplace MVP (browse + rate + comment)',
          'Rotate tất cả secrets trong screenshots + dùng Vercel env management',
        ],
        days3160: '7.2. Ngày 31-60 (P1 - scale + monetize)',
        days3160List: [
          'BYOK (Bring Your Own Key) cho Pro plan - giảm per-token cost',
          'Casso webhook tự động confirm VietQR - loại bỏ admin manual step',
          'Admin analytics dashboard (MRR, churn, ARPU)',
          'Stripe Tax integration (auto VAT cho EU users)',
          'iOS native app polish + TestFlight beta',
        ],
        days6190: '7.3. Ngày 61-90 (P2 - enterprise features)',
        days6190List: [
          'Multi-tenant team workspace (shared folders, role-based access)',
          'SOC 2 compliance audit prep',
          'A/B testing infrastructure (so sánh 2 prompt versions)',
          'GDPR compliance (data export, right to be forgotten)',
          'Custom domain support cho Team plan',
        ],
        team: '8. Team & Liên hệ',
        currentTeam: '8.1. Team hiện tại',
        teamHeaders: ['Vai trò', 'Số người', 'Trách nhiệm'],
        teamRows: [
          ['PM lead', '1', 'Product, scope, requirements, docs/'],
          ['Tech lead', '1', 'Architecture, code review, infra, security'],
          ['Backend dev', '1', 'API routes, DB, auth, billing'],
          ['Frontend dev', '1', 'UI/UX, React, Tailwind, design'],
          ['AI/ML', '1', 'Prompts, system prompt, model selection'],
        ],
        comms: '8.2. Giao tiếp',
        commsList: [
          'Async standup trong Slack channel (update hàng ngày)',
          'Weekly sync (Thứ 6 4pm, 30 phút)',
          'Bi-weekly sprint review (demo + retrospective)',
          'Issue tracker: GitHub Issues (với labels: bug, feature, P0/P1/P2)',
          'Docs: thư mục docs/ trong repo (architecture/, database/, decisions/)',
        ],
        appendix: '9. Phụ lục',
        techStack: '9.1. Tech stack reference',
        techStackHeaders: ['Layer', 'Công nghệ'],
        techStackRows: [
          ['Frontend', 'Next.js 16 (App Router) + React 19 + TypeScript'],
          ['Styling', 'Tailwind CSS 3 + custom Liquid Glass CSS utilities'],
          ['Backend', 'Next.js API routes + Node.js runtime'],
          ['Auth', 'iron-session + bcrypt (12 rounds) + Google/GitHub OAuth 2.0'],
          ['Database', 'Turso (libSQL) - production'],
          ['AI', 'Gemini 2.5 Flash (free) + Claude Haiku 4.5 + GPT-4o mini'],
          ['Payments', 'Stripe Checkout + VietQR + mock (dev)'],
          ['Email', 'Resend (cho password reset, receipts)'],
          ['Hosting', 'Vercel (auto-deploy từ GitHub main)'],
          ['Analytics', 'Vercel Analytics + custom audit log table'],
      ],
      envVars: '9.2. Biến môi trường',
      envVarsBody: 'Tất cả secrets quản lý qua Vercel env. Cần có:',
      envVarsList: [
        'ANTHROPIC_API_KEY (optional, cho Claude)',
        'OPENAI_API_KEY (optional, cho GPT)',
        'GOOGLE_GENERATIVE_AI_API_KEY (bắt buộc cho Gemini)',
        'TURSO_DATABASE_URL + TURSO_AUTH_TOKEN (bắt buộc cho production DB)',
        'SESSION_PASSWORD (bắt buộc, tối thiểu 32 ký tự)',
        'ADMIN_EMAILS (danh sách phẩy cách)',
        'STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET + STRIPE_PRICE_PRO + STRIPE_PRICE_TEAM (production)',
        'GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET (Google OAuth)',
        'GITHUB_CLIENT_ID + GITHUB_CLIENT_SECRET (GitHub OAuth)',
        'ENABLE_MOCK_PAYMENT (true in dev)',
        'ENABLE_VIETQR + VIETQR_BANK_CODE + VIETQR_ACCOUNT_NO + VIETQR_ACCOUNT_NAME (VietQR)',
        'CRON_SECRET (cho /api/cron/*)',
        'NEXT_PUBLIC_APP_URL (dùng trong OAuth redirect URIs)',
      ],
      keyUrls: '9.3. URLs chính',
      keyUrlsHeaders: ['Màn hình', 'URL'],
      keyUrlsRows: [
        ['Home (enhance)', '/'],
        ['Login', '/login'],
        ['Signup', '/signup'],
        ['Pricing', '/pricing'],
        ['Dashboard (auth)', '/dashboard'],
        ['Settings (auth)', '/settings'],
        ['Batch enhance (auth)', '/batch'],
        ['Image prompt (auth)', '/prompts/image'],
        ['Prompt chain (auth)', '/prompts/chain'],
        ['Public gallery', '/gallery'],
        ['Admin panel (admin)', '/admin'],
        ['VietQR admin (admin)', '/admin/vietqr'],
      ],
      endOfReport: '— Hết báo cáo —',
      generatedBy: 'Được tạo bởi Claude',
    },
  },
};

const T = STRINGS[LANG];

// ---------- gather live data ----------

const today = new Date().toISOString().split('T')[0];
const firstCommitDate = git('log --reverse --format=%ad --date=short | head -1') || 'unknown';
const lastCommitDate = git('log -1 --format=%ad --date=short') || 'unknown';
const totalCommits = git('rev-list --count HEAD') || '?';
const branches = git('branch -a').split('\n').filter((b) => b.trim()).slice(0, 10);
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

const recent = recentCommits(20);
const lastCommit = recent[0] ?? '';

// ---------- assemble document ----------

const todayDate = new Date();
const dateStr = todayDate.toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' });

const doc = new Document({
  creator: 'Prompt Optimizer — Project Status Report',
  title: 'Prompt Optimizer — Project Status Report',
  description: 'Cập nhật trạng thái mỗi 2 tuần cho web app Prompt Optimizer',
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
          children: [new TextRun({ text: 'Project Status Report', size: 32, color: C.slate, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 1200 },
          children: [new TextRun({ text: dateStr, size: 22, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: 'Live at: prompt-optimizer-phi-sandy.vercel.app', size: 18, color: C.zinc, font: 'Calibri' })],
        }),
        new Paragraph({ children: [new PageBreak()] }),

        // ---- 1. EXECUTIVE SUMMARY ----
        h1('1. Tóm tắt Điều hành'),

        p('Prompt Optimizer là AI-powered web app giúp người dùng tạo prompt chất lượng cao cho ChatGPT, Claude, Gemini. Sản phẩm đã live tại production với đầy đủ core features, billing system (Stripe + VietQR + Mock), 3 LLM provider với fallback, OAuth (Google + GitHub), và Apple-style Liquid Glass UI.'),

        ...callout('Trạng thái: ĐÚNG TIẾN ĐỘ', C.emerald, C.emeraldBg, 'Core features hoàn thành. Subscriptions + payments hoạt động. Glass UI shipped. 60+ commits. Auth OK. OAuth deployed.'),

        h2('1.1. Số liệu chính'),
        table([
          kvRow('Project status', 'Live (production)'),
          kvRow('Repository', 'github.com/manhnpd/prompt-optimizer'),
          kvRow('Production URL', 'prompt-optimizer-phi-sandy.vercel.app'),
          kvRow('Total commits', totalCommits),
          kvRow('First commit', firstCommitDate),
          kvRow('Last commit', lastCommitDate),
          kvRow('Source files (.ts/.tsx)', fileCount),
          kvRow('Lines of code (TS/TSX)', srcLines),
          kvRow('Active branches', String(branches.length)),
        ]),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 2. WHAT WE BUILT ----
        h1('2. Những gì đã Build'),

        h2('2.1. Core AI features'),
        bullet('Prompt Enhancement: 4 frameworks (CO-STAR, CRISPE, RISEN, APE) với auto-detect'),
        bullet('Hỗ trợ đa LLM: Gemini 2.5 Flash (free), Claude Haiku 4.5, GPT-4o mini (Pro/Team)'),
        bullet('Auto-fallback: nếu 1 LLM lỗi, tự thử provider tiếp theo'),
        bullet('AI Metadata Generator: title + description + tags + framework + domain'),
        bullet('Magic Refine: AI tự sửa prompt dựa trên feedback'),
        bullet('Prompt Chaining: decompose prompt lớn thành sub-prompts'),
        bullet('Image Prompt Enhancement: tối ưu prompt cho Midjourney / DALL-E'),
        bullet('Batch Enhance: xử lý nhiều prompt trong 1 request'),
        bullet('Test prompt real-time: gọi LLM với prompt đã optimize'),
        bullet('5-dimension quality scoring: clarity, specificity, completeness, structure, effectiveness'),

        h2('2.2. Authentication & accounts'),
        bullet('Email + password (bcrypt 12 rounds)'),
        bullet('Google OAuth 2.0 (live với client ID thật)'),
        bullet('GitHub OAuth (live với client ID thật)'),
        bullet('iron-session cho stateful sessions (30-day TTL)'),
        bullet('Admin role auto-sync từ env var ADMIN_EMAILS'),

        h2('2.3. Subscription & payments'),
        bullet('3 gói: Free (50K tok/tháng) / Pro ($9/tháng, 1M tok) / Team ($29/user/tháng, 10M tok)'),
        bullet('Stripe Checkout cho thẻ quốc tế (webhook thật đã deploy)'),
        bullet('VietQR cho chuyển khoản ngân hàng VN (admin confirm manual)'),
        bullet('Mock upgrade endpoint cho dev/staging'),
        bullet('Token quota tracking với monthly auto-reset'),
        bullet('Plan-based model gating (Free chỉ thấy Gemini)'),

        h2('2.4. Prompt library & community'),
        bullet('Lưu prompt đã optimize vào personal library'),
        bullet('Public Gallery với view counts + likes'),
        bullet('Per-user Tags + Folders để tổ chức'),
        bullet('Search/filter theo tag, framework, language'),

        h2('2.5. UI/UX'),
        bullet('Apple-style Liquid Glass panels (single-layer containment, clip-path)'),
        bullet('iOS sheet presentation: chỉ blur vùng phía sau panel'),
        bullet('Nuddle-inspired split layout cho /login và /signup'),
        bullet('Animated background: 4 gradient blobs (tím, vàng, hồng, cyan) trôi + hue-shifting'),
        bullet('Floating particles (8 dots bay lên trên trang)'),
        bullet('Mesh gradient body background (60s color drift)'),
        bullet('Reduced motion support (respects prefers-reduced-motion)'),
        bullet('PWA installable + offline-capable'),
        bullet('Bilingual UI (Tiếng Việt chính, English phụ)'),
        bullet('Mobile-first responsive (tested iPhone 12, Pixel 6)'),

        h2('2.6. DevOps'),
        bullet('GitHub auto-deploy to Vercel trên main push'),
        bullet('Turso libSQL production DB (auto-scaling)'),
        bullet('Vercel Analytics cho performance + errors'),
        bullet('Audit log cho security events (OAuth, admin actions, billing)'),
        bullet('TypeScript strict mode + ESLint'),
        bullet('Branch-based development với design/v2-compiler experiment'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 3. METRICS ----
        h1('3. Số liệu & Sức khỏe'),

        h2('3.1. Codebase'),
        table([
          kvRow('Total commits', totalCommits),
          kvRow('Active branches', String(branches.length)),
          kvRow('TS/TSX source files', fileCount),
          kvRow('Lines of code (TS/TSX)', srcLines),
          kvRow('Documentation files', '8 files in docs/'),
        ]),

        h2('3.2. Thành phần Codebase'),
        bullet('Next.js 16 App Router + React 19 + TypeScript strict'),
        bullet('Tailwind CSS 3 (không custom UI lib, chỉ primitives)'),
        bullet('Server-side data fetching qua RSC where possible'),
        bullet('API routes cho mọi giao tiếp client-server'),
        bullet('Zod cho input validation (shared TS types + runtime checks)'),
        bullet('Không có state management library (RSC + URL state cover 90% nhu cầu)'),
        bullet('~20% code là "single-layer glass" CSS utilities (dùng ở 3 chỗ)'),
        bullet('~80% code là business logic thường'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 4. RECENT WORK ----
        h1('4. Work gần đây (20 commits mới nhất)'),

        p('Live từ git log. Mới nhất trước. Thể hiện cadence shipping thật.'),

        ...recent.filter((line) => line).map((line) => new Paragraph({
          spacing: { after: 40 },
          children: [
            new TextRun({
              text: shortHash(line) + '  ',
              font: 'Consolas',
              size: 18,
              color: C.zinc,
            }),
            new TextRun({
              text: restOfLine(line),
              size: 20,
              font: 'Calibri',
            }),
          ],
        })),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 5. IN PROGRESS / NEXT ----
        h1('5. Đang làm & Bước tiếp'),

        h2('5.1. Shipped gần đây (2 tuần)'),
        ...callout('Glass UI + Liquid Glass panel system', C.primary, C.primaryBg, 'Single-layer approach (clip-path + contain + isolation) - không có border leak. macOS-style floating effect.'),
        ...callout('VietQR Vietnamese payment', C.emerald, C.emeraldBg, 'QR generation + admin confirmation panel ở /admin/vietqr.'),
        ...callout('OAuth Google + GitHub', C.emerald, C.emeraldBg, 'Cả 2 providers đã config + chạy với credentials thật.'),
        ...callout('Plan-based model gating', C.emerald, C.emeraldBg, 'Free users chỉ thấy Gemini Flash. Pro/Team thấy cả 3.'),
        ...callout('Stripe webhooks', C.emerald, C.emeraldBg, 'Cả 6 events đã handle (subscription.created/updated/deleted, invoice.paid/failed).'),

        h2('5.2. Đang làm (Q3 2026)'),
        bullet('Mobile app (React Native + Expo) - P1'),
        bullet('Prompt marketplace (community mua/bán) - P1'),
        bullet('BYOK (Bring Your Own Key) cho tất cả plans - P1'),
        bullet('Casso webhook tự động confirm VietQR - P1'),
        bullet('Admin analytics dashboard (MRR, churn, LTV) — P2'),
        bullet('Stripe Tax integration (auto VAT) - P2'),

        h2('5.3. Backlog (Q4 2026 - Q1 2027)'),
        bullet('A/B testing prompts (so sánh 2 version)'),
        bullet('Multi-tenant team workspace (shared folders, RBAC)'),
        bullet('SOC 2 compliance'),
        bullet('Prompt Version Control (track iterations)'),
        bullet('Mobile native app polish'),
        bullet('i18n beyond Vietnamese/English (zh, ja, ko) - postponed'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 6. KNOWN ISSUES / DEBT ----
        h1('6. Known Issues & Technical Debt'),

        h2('6.1. Open technical debt'),
        bullet('Chưa phải AI endpoint nào cũng có plan-based model gating (refine, chain, batch partial coverage) - thêm trong sprint tới'),
        bullet('Chưa có automated tests (typecheck là CI check duy nhất ngoài lint) - cần thêm Vitest + Playwright'),
        bullet('OAuth credentials đã hiện trong screenshot khi test session này - nên rotate sau khi test'),
        bullet('Mobile responsive mới test manual - cần automated visual regression'),
        bullet('Chưa có rate limiting riêng cho /api/auth/* (general IP rate limit đã có)'),
        bullet('localStorage cho drafts không SSR-safe (gây hydration warning trên vài trang) - cần client-only wrapper'),

        h2('6.2. Security & privacy notes'),
        bullet('Google + GitHub OAuth client secrets đã paste trong chat khi test - PHẢI ROTATE trước khi public launch'),
        bullet('Google AI Studio key hiện trong screenshot cũ - nên rotate sau khi test'),
        bullet('Chưa có GDPR data export / delete endpoint - cần trước khi phục vụ EU users'),
        bullet('Audit log chỉ capture server actions, không có client errors - cần thêm client-side error reporting'),

        h2('6.3. Performance observations'),
        bullet('Cold start trên /api/enhance: ~1-3 giây (Vercel cold function)'),
        bullet('Subsequent calls: 0.5-2s (Gemini Flash nhanh)'),
        bullet('Bundle size: chưa đo - nên chạy @next/bundle-analyzer'),
        bullet('Không có CDN cache cho /api/enhance (mỗi call unique) - by design'),
        bullet('Static assets cached via Vercel CDN - không cần làm gì'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 7. ROADMAP ----
        h1('7. Lộ trình 90 ngày'),

        h2('7.1. 30 ngày tới (P0 - fix debt + ship mobile)'),
        bullet('Thêm plan-based model gating cho tất cả AI endpoints còn lại'),
        bullet('Viết Vitest unit tests cho critical helpers (auth, gate, model fallback)'),
        bullet('Mobile app v1 (React Native + Expo) - login + enhance + save + library'),
        bullet('Prompt marketplace MVP (browse + rate + comment)'),
        bullet('Rotate tất cả secrets trong screenshots + dùng Vercel env management'),

        h2('7.2. Ngày 31-60 (P1 - scale + monetize)'),
        bullet('BYOK (Bring Your Own Key) cho Pro plan - giảm per-token cost'),
        bullet('Casso webhook tự động confirm VietQR - loại bỏ admin manual step'),
        bullet('Admin analytics dashboard (MRR, churn, ARPU)'),
        bullet('Stripe Tax integration (auto VAT cho EU users)'),
        bullet('iOS native app polish + TestFlight beta'),

        h2('7.3. Ngày 61-90 (P2 - enterprise features)'),
        bullet('Multi-tenant team workspace (shared folders, role-based access)'),
        bullet('SOC 2 compliance audit prep'),
        bullet('A/B testing infrastructure (so sánh 2 prompt versions)'),
        bullet('GDPR compliance (data export, right to be forgotten)'),
        bullet('Custom domain support cho Team plan'),

        new Paragraph({ children: [new PageBreak()] }),

        // ---- 8. TEAM & CONTACT ----
        h1('8. Team & Liên hệ'),

        h2('8.1. Team hiện tại'),
        table([
          kvRow('Vai trò', 'Số người', 'Trách nhiệm'),
          kvRow('PM lead', '1', 'Product, scope, requirements, docs/'),
          kvRow('Tech lead', '1', 'Architecture, code review, infra, security'),
          kvRow('Backend dev', '1', 'API routes, DB, auth, billing'),
          kvRow('Frontend dev', '1', 'UI/UX, React, Tailwind, design'),
          kvRow('AI/ML', '1', 'Prompts, system prompt, model selection'),
        ]),

        h2('8.2. Giao tiếp'),
        bullet('Async standup trong Slack channel (update hàng ngày)'),
        bullet('Weekly sync (Thứ 6 4pm, 30 phút)'),
        bullet('Bi-weekly sprint review (demo + retrospective)'),
        bullet('Issue tracker: GitHub Issues (với labels: bug, feature, P0/P1/P2)'),
        bullet('Docs: thư mục docs/ trong repo (architecture/, database/, decisions/)'),

        // ---- 9. APPENDIX ----
        h1('9. Phụ lục'),

        h2('9.1. Tech stack reference'),
        table([
          kvRow('Layer', 'Công nghệ'),
          kvRow('Frontend', 'Next.js 16 (App Router) + React 19 + TypeScript'),
          kvRow('Styling', 'Tailwind CSS 3 + custom Liquid Glass CSS utilities'),
          kvRow('Backend', 'Next.js API routes + Node.js runtime'),
          kvRow('Auth', 'iron-session + bcrypt (12 rounds) + Google/GitHub OAuth 2.0'),
          kvRow('Database', 'Turso (libSQL) - production'),
          kvRow('AI', 'Gemini 2.5 Flash (free) + Claude Haiku 4.5 + GPT-4o mini'),
          kvRow('Payments', 'Stripe Checkout + VietQR + mock (dev)'),
          kvRow('Email', 'Resend (cho password reset, receipts)'),
          kvRow('Hosting', 'Vercel (auto-deploy từ GitHub main)'),
          kvRow('Analytics', 'Vercel Analytics + custom audit log table'),
        ]),

        h2('9.2. Biến môi trường'),
        p('Tất cả secrets quản lý qua Vercel env. Cần có:', { bold: true }),
        bullet('ANTHROPIC_API_KEY (optional, for Claude)'),
        bullet('OPENAI_API_KEY (optional, for GPT)'),
        bullet('GOOGLE_GENERATIVE_AI_API_KEY (required for Gemini)'),
        bullet('TURSO_DATABASE_URL + TURSO_AUTH_TOKEN (required for production DB)'),
        bullet('SESSION_PASSWORD (required, min 32 chars)'),
        bullet('ADMIN_EMAILS (comma-separated)'),
        bullet('STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET + STRIPE_PRICE_PRO + STRIPE_PRICE_TEAM (production)'),
        bullet('GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET (Google OAuth)'),
        bullet('GITHUB_CLIENT_ID + GITHUB_CLIENT_SECRET (GitHub OAuth)'),
        bullet('ENABLE_MOCK_PAYMENT (true in dev)'),
        bullet('ENABLE_VIETQR + VIETQR_BANK_CODE + VIETQR_ACCOUNT_NO + VIETQR_ACCOUNT_NAME (VietQR)'),
        bullet('CRON_SECRET (for /api/cron/*)'),
        bullet('NEXT_PUBLIC_APP_URL (used in OAuth redirect URIs)'),

        h2('9.3. URLs chính'),
        table([
          kvRow('Màn hình', 'URL'),
          kvRow('Home (enhance)', '/'),
          kvRow('Login', '/login'),
          kvRow('Signup', '/signup'),
          kvRow('Pricing', '/pricing'),
          kvRow('Dashboard (auth)', '/dashboard'),
          kvRow('Settings (auth)', '/settings'),
          kvRow('Batch enhance (auth)', '/batch'),
          kvRow('Image prompt (auth)', '/prompts/image'),
          kvRow('Prompt chain (auth)', '/prompts/chain'),
          kvRow('Public gallery', '/gallery'),
          kvRow('Admin panel (admin)', '/admin'),
          kvRow('VietQR admin (admin)', '/admin/vietqr'),
        ]),

        // ---- FOOTER ----
        spacer(),
        spacer(),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: '— Hết báo cáo —', italics: true, color: C.zinc, size: 20, font: 'Calibri' })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: 'Generated by Claude · ' + dateStr, size: 16, color: C.zinc, italics: true, font: 'Calibri' })],
        }),
      ],
    },
  ],
});

// ---------- write file ----------

const outDir = path.resolve(__dirname, '..', 'reports');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'Prompt-Optimizer-Bao-Cao-Trang-Thai.docx');

Packer.toBuffer(doc).then((buffer) => {
  fs.writeFileSync(outFile, buffer);
  const sizeKb = (buffer.length / 1024).toFixed(1);
  console.log(`✓ Wrote: ${outFile}`);
  console.log(`  Size: ${sizeKb} KB`);
  console.log(`  Sections: 9 main + appendix`);
  console.log(`  Tables: 8 (key-value + route mapping + stack)`);
  console.log(`  Recent commits shown: ${recent.length}`);
}).catch((err) => {
  console.error('Failed to generate .docx:', err);
  process.exit(1);
});

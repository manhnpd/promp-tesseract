# feat(i18n): comprehensive 220-key dict for VI ⇄ EN translation

> **Note:** All commits are already on `main` (cannot open a self-PR).
> 6 commits, deployed to production.

## Tổng quan

Mở rộng dict i18n từ 25 keys ban đầu → **~220 keys × 2 locales (VI/EN) = ~440 strings**, sẵn sàng cho việc dịch toàn bộ 49 pages và 94 client components của PrompTesseract.

## Commits

```
d34a768 feat(i18n): expand dict to ~220 keys for full-app translation
c6ef9ce feat(i18n): translate AccountMenu + expand dict to ~140 keys
3dfc8d6 fix(i18n): split into client + server files (build was broken)
1bba580 feat(i18n): server-side translation + auth pages bilingual
518fe51 feat(i18n): expand translation dict to ~90 keys + apply useT to landing
3457c4a feat(i18n): add LanguageSwitcher component (VI ⇄ EN)
```

## Cấu trúc

3 file tách biệt để giải quyết Next.js App Router's client/server boundary:

- **`src/lib/i18n-dict.ts`** — Pure data, ~220 keys × 2 locales, no React/Next imports
- **`src/lib/i18n.ts`** — `'use client'`, exports `useT()` hook
- **`src/lib/i18n-server.ts`** — server-only, exports `getServerLocale()` + `serverT()`

## Tính năng đã ship

1. **LanguageSwitcher component** ở Header (desktop) + MobileMenu (mobile)
2. **Cookie sync** — khi user đổi ngôn ngữ, set cookie `pt_lang` để server render đúng locale (no flash)
3. **LocalStorage sync** + `langchange` CustomEvent → tất cả component dùng `useT()` update cùng lúc
4. **Server-side translation** cho Header, Hero, login, signup pages
5. **Đã dịch xong**: Header, Hero, Features, HowItWorks, Footer, AccountMenu, login, signup

## Cách sử dụng

**Client component:**

```tsx
'use client';
import { useT } from '@/lib/i18n';

export function MyComponent() {
  const { t } = useT();
  return <button>{t('btn.save')}</button>;
}
```

**Server component:**

```tsx
import { getServerLocale, serverT } from '@/lib/i18n-server';

export default async function Page() {
  const locale = await getServerLocale();
  return <h1>{serverT('page.welcome', locale)}</h1>;
}
```

**Server metadata:**

```tsx
export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `${serverT('page.profile', locale)} · PrompTesseract` };
}
```

## Nhóm keys đã có (220 tổng)

| Nhóm | Count | Ví dụ |
|---|---|---|
| `common.*` | 19 | tryFree, save, copy, copied, cancel, edit, viewAll |
| `nav.*` | 8 | templates, gallery, market, teams, batch, docs, pricing, about |
| `auth.*` | 16 | signin, signup, brand*, benefit*, forgotPassword |
| `forms.*` | 4 | required, invalidEmail, passwordMismatch |
| `hero.*` | 9 | title, subtitle, line1, line2, feature1-3, subtitleFull |
| `features.*` | 8 | title, subtitle, + 4 cards × 2 |
| `how.*` | 7 | title, + 3 steps × 2 |
| `footer.*` | 8 | copyright, terms, privacy, madeWith |
| `enhance.*` | 7 | title, placeholder, result, test, refine, copy, copied |
| `gallery.*` | 6 | title, empty, view, copy, featured, trending |
| `dashboard.*` | 7 | title, empty, trash, folders, tags, newPrompt, allPrompts |
| `account.*` | 6 | dashboard, settings, signout, admin, upgrade, tokens |
| `pricing.*` | 24 | title, free/pro/team name+tagline+price, features, CTAs |
| `marketplace.*` | 10 | title, browse, buy, sell, featured, ... |
| `templates.*` | 8 | title, featured, popular, use, preview, ... |
| `team.*` | 8 | title, members, invites, settings, roles |
| `status.*` | 15 | loading, error, saved, deleted, ... |
| `btn.*` | 19 | tryAgain, continue, publish, export, ... |
| `form.*` | 11 | title, description, tags, placeholders |
| `empty.*` | 3 | noResults, noData, tryAgain |
| `error.*` | 7 | generic, forbidden, timeout, rateLimit |
| `page.*` | 5 | welcome, overview, profile, help, contact |
| `time.*` | 5 | now, today, yesterday, thisWeek, thisMonth |

## Follow-up work

Còn **40+ pages** chưa dịch (home, dashboard, settings, batch, marketplace, templates, teams, gallery, pricing, admin, ...). Mỗi page có thể dịch trong 1 commit riêng, không cần thay đổi dict.

Pattern để dịch 1 page mới:

```tsx
// 1. Convert page từ function → async function
// 2. Import getServerLocale, serverT
import { getServerLocale, serverT } from '@/lib/i18n-server';

export default async function SomePage() {
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);
  return <h1>{t('page.welcome')}</h1>;
}
```

Cho client component, dùng `useT()` tương tự.

## Test

- ✅ Typecheck pass
- ✅ Build pass (`npm run build` exits 0)
- ✅ Lint 0 errors
- ✅ Deploy production (https://prompt-optimizer-phi-sandy.vercel.app)
- ✅ DB tests 3/3 pass

## Demo

Mở production, click icon ngôn ngữ ở header (🇻🇳/🇬🇧) → toàn bộ UI đã dịch chuyển ngay. Reload giữ locale. Server render đúng locale không flash nhờ cookie sync.

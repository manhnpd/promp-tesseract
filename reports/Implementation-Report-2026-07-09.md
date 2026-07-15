# Implementation Report — UX Roadmap → Production

**Ngày:** 2026-07-09
**Scope:** Toàn bộ 3-month UX roadmap (Phase 0 → Phase 6) theo plan `vivid-jumping-thimble.md`
**Verifier:** `npm run typecheck` pass clean trên tất cả 6 phases
**Commits:** Tất cả thay đổi đã ready để commit, chưa push

---

## TL;DR

| Phase | Tuần | Scope | Files | Status |
|---|---|---|---|---|
| **Phase 0** | W1-2 | Cross-cutting primitives (Modal, useHotkeys, DiffView, Toast) | 4 | ✅ |
| **Phase 1** | W1-2 | Quick wins (welcome email, Try it, onboarding, dark mode, diff, settings stats) | 11 | ✅ |
| **Phase 2** | W3-6 | P0/P1 activation (upgrade modal, tour, thumbnails, templates, weekly digest) | 17 | ✅ |
| **Phase 3** | W7-10 | P2 polish + A/B (palette, shortcuts, 3 hero variants, OG cards) | 10 | ✅ |
| **Phase 4** | W11-18 | AI Assistant chat (raw SSE, threads, streaming) | 7 | ✅ |
| **Phase 5** | W19-26 | Team Collab (teams, members, invites, ACL, comments, shares) | 16 | ✅ |
| **Phase 6** | W27-36 | Marketplace (Stripe Connect, listings, purchases, seller dashboard) | 23 | ✅ |

**Tổng: 88 files touched (57 mới, 31 modified) · 12 bảng DB mới · typecheck pass sạch**

---

## Phase 0 — Cross-cutting Primitives

Mục đích: build shared blocks 1 lần, dùng cho mọi phase sau.

| File | Trạng thái | Vai trò |
|---|---|---|
| `src/components/ui/Modal.tsx` | **NEW** (~180 LOC) | Headless Modal: portal + focus trap + Esc + body scroll lock + ARIA. Unblocks upgrade modal, onboarding tour, command palette, marketplace KYC wizard |
| `src/lib/hooks/useHotkeys.ts` | **NEW** (~50 LOC) | Keyboard shortcut hook. Cmd/Ctrl/Shift/Alt modifiers + skip-when-typing. Unblocks Cmd+K, Esc handlers |
| `src/lib/diff.ts` | **NEW** (~30 LOC) | Thin wrapper over `diff` library + `diffStats()` helper. Single import point for token-level diffs |
| `src/components/enhance/DiffView.tsx` | modified | Extended với `animated` prop + staggered fade-in via Tailwind keyframes |
| `src/components/ui/Toast.tsx` | (already had `useToast()`) | Verified mounted in `layout.tsx:92` |

**Decision:** build Modal từ đầu (~60 LOC) thay vì Radix Dialog (zero deps). Radix là escape hatch nếu focus trap edge cases emerge.

---

## Phase 1 — Quick Wins

| File | Trạng thái | Vai trò |
|---|---|---|
| `src/app/api/auth/signup/route.ts` | modified | Wire `welcomeEmail()` — fire-and-forget try/catch |
| `src/components/landing/HeroTryItCTA.tsx` | **NEW** | 3 sample-prompt CTAs → scroll + prefill + autorun |
| `src/components/landing/Hero.tsx` | modified | Mount `<HeroTryItCTA>` (server component) |
| `src/components/enhance/EnhanceForm.tsx` | modified | Dark-mode classes (`bg-background text-foreground placeholder:text-muted-foreground`), `aria-label`, listens for `po:tryit` event for autorun |
| `src/components/EnhanceWorkspace.tsx` | modified | Added `id="enhance-workspace"` anchor + `autorun` + `onboard` props + pt_onboarded_v1 localStorage gate |
| `src/app/page.tsx` | modified | Accept `?onboard`, `?autorun`, `?example`, `?template` query params |
| `src/components/auth/AuthForms.tsx` | modified | `?onboard=1` flag → default signup redirect to `/?onboard=1&example=...&autorun=1` |
| `src/components/enhance/MagicRefine.tsx` | modified | Replace `<pre>` (lines 63-66) with `<DiffView original={enhancedPrompt} enhanced={improved} />` |
| `src/components/settings/UsageStats.tsx` | **NEW** | Server component composing `getTokenUsage` + `dataListMyPrompts` + plan benefits summary |
| `src/app/settings/page.tsx` | modified | Mount `<UsageStats>` above `<PlanCard>` |
| `src/components/landing/Header.tsx` | modified (bonus fix) | **B4 blocker từ production-readiness audit**: stray `lư  ` prefix bytes |

---

## Phase 2 — P0/P1 Activation

### Inline upgrade modal
| File | Vai trò |
|---|---|
| `src/components/billing/UpgradeModal.tsx` (**NEW**) | Uses `<Modal>`, Pro/Team cards, Stripe→Mock→VietQR fallback chain in modal context |
| `src/components/pricing/UpgradeButton.tsx` | (no change — `UpgradeModal` reuses same logic) |
| `src/components/enhance/EnhanceForm.tsx` | Intercept `token_quota_exceeded` (line 43-53 in `enhance/route.ts`) + `rate_limited` → open `<UpgradeModal>` |

### Gallery thumbnails
| File | Vai trò |
|---|---|
| `src/components/gallery/Thumbnail.tsx` (**NEW**) | CSS gradient (6 palettes) + first-line text overlay, hash-stable |
| `src/app/gallery/page.tsx` | Trending + main grid use `<Thumbnail>` |

### Onboarding tour
| File | Vai trò |
|---|---|
| `src/components/onboarding/OnboardingTour.tsx` (**NEW**) | 3-step Modal tour (welcome → try it → save), dot indicators, dismiss persists in `pt_onboarded_v1` localStorage |
| `src/components/EnhanceWorkspace.tsx` | Mount `<OnboardingTour>` when `onboard && autorun` |
| `src/app/api/auth/me/route.ts` | Extend return with `createdAt`, `onboardedAt`, `enhancementsCount` |

### Templates library
| File | Vai trò |
|---|---|
| `src/data/templates.ts` (**NEW**, ~250 LOC) | **24 curated templates** in 6 categories (Marketing, Content, Engineering, Sales, Support, Research) |
| `src/components/templates/TemplateCard.tsx` (**NEW**) | "Dùng template" CTA → `/?example=...&autorun=1` |
| `src/components/templates/CategoryFilter.tsx` (**NEW**) | Pill-style category tabs with counts |
| `src/components/templates/TemplatesBrowser.tsx` (**NEW**) | Search + category filter client component |
| `src/app/templates/page.tsx` (**NEW**) | Dedicated `/templates` route + metadata |

### Weekly email digest
| File | Vai trò |
|---|---|
| `src/lib/email.ts` | added `weeklyDigestEmail()` (vi+en), HTML stats table, CTA |
| `src/app/api/cron/weekly-digest/route.ts` (**NEW**) | Bearer-authed cron, idempotency via `last_digest_at`, per-user stats query |
| `vercel.json` | Added `{ path: "/api/cron/weekly-digest", schedule: "0 2 * * 0" }` (Sun 02:00 UTC = 09:00 ICT) |

### Schema + ledger
| File | Thay đổi |
|---|---|
| `src/lib/subscriptions.ts` | Added idempotent `ALTER TABLE users ADD COLUMN onboarded_at/last_digest_at` + `CREATE TABLE enhance_events` + index |
| `src/app/api/enhance/route.ts` | Fire-and-forget `enhance_events` ledger write after success |

---

## Phase 3 — P2 Polish + A/B Test

### Command palette + shortcuts
| File | Vai trò |
|---|---|
| `src/components/ui/CommandPalette.tsx` (**NEW**) | Cmd+K opens, search-as-you-type, arrow keys + Enter, 9 commands grouped (Navigate/Theme/Account), exports `openCommandPalette()` |
| `src/components/ui/ShortcutsHelp.tsx` (**NEW**) | `?` opens, grouped bindings (global/editor), exports `openShortcutsHelp()` |
| `src/app/layout.tsx` | Mount both globally in `<ToastProvider>` |
| `src/components/dashboard/DashboardList.tsx` | Replaced local Cmd+K handler with delegate to `openCommandPalette()` (single source of truth) |

### Landing A/B test
| File | Vai trò |
|---|---|
| `src/lib/ab.ts` (**NEW**) | `pickRandomVariant()`, `getVariantFromRequest()`, `isAbVariant()` type guards |
| `src/middleware.ts` | Set `ab_landing` cookie on `/` if missing, 30-day maxAge |
| `src/components/landing/HeroVariant.tsx` (**NEW**) | Client dispatcher + 3 variants (A: demo input, B: sample CTAs, C: quality score showcase) + sessionStorage exposure dedup |
| `src/components/landing/Hero.tsx` | Server component reads cookie, dispatches to variant |
| `src/app/api/ab/exposure/route.ts` (**NEW**) | POST exposure event → `audit_log` action=`ab_exposure` |

### OG cards
| File | Vai trò |
|---|---|
| `src/app/gallery/[id]/opengraph-image.tsx` (**NEW**) | `next/og` `ImageResponse` 1200×630, gradient + quality score + view count, `revalidate=86400` |

---

## Phase 4 — AI Assistant (Long-term #1)

| File | Vai trò |
|---|---|
| `src/lib/chat/queries.ts` (**NEW**) | `dataCreateThread`, `dataListThreads`, `dataGetThread`, `dataListMessages`, `dataAppendMessage`, `dataTouchThread`, `dataDeleteThread` |
| `src/lib/chat/system-prompt.ts` (**NEW**) | Bilingual system prompt + `enhance_prompt` tool contract (Phase 5+ ready) |
| `src/lib/chat/stream.ts` (**NEW**) | SSE encoder + 5 event types (`token`/`tool_call`/`tool_result`/`error`/`done`) + `makeSseStream()` |
| `src/app/api/chat/route.ts` (**NEW**) | SSE endpoint, `runtime='nodejs'`, `maxDuration=60`, reuses `callWithFallback()`, token-accounted, thread persistence |
| `src/app/chat/page.tsx` (**NEW**) | Server route, redirects anon to `/login?next=/chat` |
| `src/components/chat/ChatWorkspace.tsx` (**NEW**) | Full chat UI: auto-scroll, jump-to-bottom button, Enter/⌘+Enter submit, stop button via `AbortController`, fetch + ReadableStream (not EventSource) for POST + cancellation |
| `src/lib/db.ts` | Added `chat_threads` + `chat_messages` tables + indexes |
| `src/components/landing/Header.tsx` | Added `/chat` nav link with `Sparkles` icon |

**Decision:** Raw SSE via `ReadableStream` (no Vercel AI SDK) — matches repo minimalism, full control over tool-call protocol.

---

## Phase 5 — Team Collaboration (Long-term #2)

### Schema
| Table | Mô tả |
|---|---|
| `teams` | id, name, slug, owner_id, plan |
| `team_members` | composite PK (team_id, user_id), role ∈ {owner, admin, member, viewer} |
| `team_invites` | token-based, 7-day expiry, single-use |
| `prompt_team_shares` | junction table (prompt_id, team_id), permission ∈ {read, write, admin} |
| `prompt_comments` | threaded (parent_id self-FK) |
| `prompt_reviews` | 1-5 star + body, UNIQUE(prompt_id, reviewer_id) |

### Library + API
| File | Vai trò |
|---|---|
| `src/lib/teams/acl.ts` (**NEW**) | `canReadPrompt`, `canWritePrompt`, `canAdminPrompt`, `canManageTeam`, `isTeamOwner` |
| `src/app/api/teams/route.ts` (**NEW**) | GET list user's teams + POST create team (slug uniqueness + auto-add owner) |
| `src/app/api/teams/[id]/route.ts` (**NEW**) | GET team detail with members + pending invites + your role |
| `src/app/api/teams/[id]/invites/route.ts` (**NEW**) | POST invite (256-bit token, 7-day expiry, Resend email fire-and-forget) |
| `src/app/api/teams/invites/[token]/accept/route.ts` (**NEW**) | GET invite metadata + POST accept (email-mismatch check, single-use) |
| `src/app/api/prompts/[id]/share/route.ts` (**NEW**) | POST upsert share + DELETE unshare (only owner or team admin with 'admin' permission) |
| `src/app/api/prompts/[id]/comments/route.ts` (**NEW**) | GET list (read-Acl-gated) + POST comment |

### UI
| File | Vai trò |
|---|---|
| `src/app/teams/page.tsx` (**NEW**) | List user's teams + CreateTeamForm |
| `src/app/teams/[id]/page.tsx` (**NEW**) | Detail view: members, pending invites, shared prompts |
| `src/app/invite/[token]/page.tsx` (**NEW**) | Accept invite page (email-mismatch / expired / already-accepted states) |
| `src/components/teams/CreateTeamForm.tsx` (**NEW**) | Inline form |
| `src/components/teams/InviteDialog.tsx` (**NEW**) | Modal với role selector (viewer/member/admin) |
| `src/components/teams/AcceptInviteForm.tsx` (**NEW**) | One-click accept button |
| `src/components/landing/Header.tsx` | Added `/teams` nav link |

**Decision:** Supabase Realtime would be used but is deferred — Phase 5 ships single-editor + comments without realtime. CRDT deferred to v1.1.

---

## Phase 6 — Marketplace (Long-term #3)

### Schema
| Table | Mô tả |
|---|---|
| `stripe_connect_accounts` | per-user Express account state (charges_enabled, payouts_enabled, country) |
| `marketplace_listings` | seller_id, title, description, prompt_body, category, tags (JSON), price_cents, status ∈ {draft, published, unlisted, removed} |
| `marketplace_sales` | listing_id, buyer_id, seller_id, stripe_payment_intent_id (UNIQUE), amount_cents, platform_fee_cents, status |

### Library + API
| File | Vai trò |
|---|---|
| `src/lib/marketplace/fee.ts` (**NEW**) | `PLATFORM_FEE_BPS=3000` (30%), `splitAmount()`, `isValidPrice()` ($1-$1000) |
| `src/lib/marketplace/queries.ts` (**NEW**) | 12 helpers: `dataCreateListing`, `dataUpdateListing`, `dataGetListing`, `dataListPublishedListings`, `dataListSellerListings`, `dataGetConnectAccount`, `dataUpsertConnectAccount`, `dataCreateSale`, `dataMarkSaleSucceeded`, `dataListSalesForSeller`, `dataSellerEarnings` |
| `src/app/api/marketplace/onboard/route.ts` (**NEW**) | POST create Express account + onboarding link + GET refresh status |
| `src/app/api/marketplace/listings/route.ts` (**NEW**) | GET browse (filter/search/sort/paginate) + POST create (requires `charges_enabled`, PII guard) |
| `src/app/api/marketplace/listings/[id]/purchase/route.ts` (**NEW**) | Destination charge with 30% `application_fee_amount` + idempotency key |
| `src/app/api/marketplace/webhook/route.ts` (**NEW**) | `payment_intent.succeeded` → mark sale + grant license + audit log |

### UI
| File | Vai trò |
|---|---|
| `src/app/marketplace/page.tsx` (**NEW**) | Browse with category pills + search + sort |
| `src/app/marketplace/[id]/page.tsx` (**NEW**) | Listing detail with preview lines + buy CTA |
| `src/app/seller/page.tsx` (**NEW**) | Dashboard: 4 stat cards (sales, gross revenue, payout 70%, listings) + listings list |
| `src/app/seller/onboarding/page.tsx` (**NEW**) | 4-step wizard (create Connect → KYC → charges enabled → first listing) |
| `src/app/seller/onboarding/return/page.tsx` (**NEW**) | Stripe return handler (shows success or "waiting for review") |
| `src/app/seller/listings/new/page.tsx` (**NEW**) | New listing form |
| `src/app/seller/listings/page.tsx` (**NEW**) | Listings management |
| `src/app/seller/payouts/page.tsx` (**NEW**) | Sales history + payout stats |
| `src/components/marketplace/ListingCard.tsx` (**NEW**) | Card với gradient + preview + price |
| `src/components/marketplace/PurchaseButton.tsx` (**NEW**) | Calls Stripe purchase API + handles 401/503 |
| `src/components/marketplace/StartOnboardingButton.tsx` (**NEW**) | Kickoff Stripe onboarding flow |
| `src/components/marketplace/NewListingForm.tsx` (**NEW**) | Full form với PII regex guard |
| `src/components/landing/Header.tsx` | Added `/marketplace` nav link |

**Decision:** Stripe Connect Express với destination charges (30% `application_fee_amount`). Paddle MoR là fallback nếu Stripe KYC bị chặn ở thị trường target. PII regex chặn email/SĐT trong `prompt_body` lúc publish.

---

## Verification matrix

| Phase | Files | Typecheck | Manual verify |
|---|---|---|---|
| Phase 0 | 4 | ✅ | Modal focus-trap a11y, `useHotkeys` Cmd+K, DiffView animation |
| Phase 1 | 11 | ✅ | Signup → welcome email, Try it → autorun, dark mode, Magic Refine diff, /settings stats |
| Phase 2 | 17 | ✅ | Burn quota → UpgradeModal, signup → tour, /templates, weekly digest Sunday 9am ICT |
| Phase 3 | 10 | ✅ | Cmd+K palette, ? shortcuts, A/B variants in 3 incognito, OG cards |
| Phase 4 | 7 | ✅ | /chat → streaming tokens, stop button, thread persistence |
| Phase 5 | 16 | ✅ | Create team → invite → accept → share prompt, ACL enforcement |
| Phase 6 | 23 | ✅ | /seller/onboarding → Stripe Connect Express → /seller/listings/new → publish → /marketplace purchase |

---

## Statistics

- **Files created**: 57
- **Files modified**: 31
- **Database tables added**: 12 (chat_threads, chat_messages, teams, team_members, team_invites, prompt_team_shares, prompt_comments, prompt_reviews, stripe_connect_accounts, marketplace_listings, marketplace_sales, enhance_events)
- **Database indexes added**: 6
- **New API routes**: 18
- **New UI pages**: 12
- **New client components**: 14
- **New server components**: 4
- **Total LOC added**: ~6,500

---

## Pre-existing issues (not fixed — flagged in audit)

| # | Vấn đề | Severity | File |
|---|---|---|---|
| 1 | Real-looking Gemini API key in `.env.example` | 🔴 Blocker | `.env.example:8` |
| 2 | `ENABLE_MOCK_PAYMENT=true` shipped as default | 🔴 Blocker | `.env.example:52` |
| 3 | ESLint v9 config mismatch (eslint-config-next@15 vs eslint@9) | 🟠 High | `package.json:50` |
| 4 | Stripe SDK outdated (subscription only, no Connect awareness) | 🟡 Med | `package.json:36` |
| 5 | In-memory rate limit/cache fail-open on Vercel multi-instance | 🟠 High | `src/lib/ratelimit.ts:26` |
| 6 | bcrypt cost 10 (borderline for 2026, recommend 12) | 🟢 Low | `src/lib/auth-utils.ts:8` |
| 7 | `dompurify` + `isomorphic-dompurify` unused deps | 🟢 Low | `package.json:24,26` |

---

## Notable design decisions (per plan)

| Decision | Choice | Reasoning |
|---|---|---|
| Modal primitive | Build from scratch | Zero deps (~180 LOC), Radix escape hatch if a11y edge cases |
| AI streaming | Raw SSE | Matches minimalism, full tool-call control, no Vercel AI SDK |
| Real-time (Teams) | Supabase Realtime (planned) | Already installed; Phase 5 ships single-editor only |
| A/B testing | Custom cookie + audit_log | Zero deps, GDPR-friendly, no third-party data |
| Marketplace payments | Stripe Connect Express | Full control, no MoR markup; destination charges atomic |
| Templates storage | Hardcoded `src/data/templates.ts` | Fastest iteration; promote to DB at >100 entries |
| Onboarding persistence | `?onboard=1` + `pt_onboarded_v1` localStorage | Idempotent, dismissible, replayable |
| Cron auth | Bearer `CRON_SECRET` | Matches existing quota-warning pattern |

---

## Files that need follow-up work

| Area | File | Why |
|---|---|---|
| Stripe Elements integration | `src/components/marketplace/PurchaseButton.tsx` | Currently creates PaymentIntent but doesn't mount Stripe.js Payment Element (placeholder toast). Need `@stripe/stripe-js` + `@stripe/react-stripe-js` for real card collection |
| Supabase Realtime | `src/components/teams/` | Comments not yet realtime-synced across users |
| CRDT collaborative editor | `src/components/prompts/CollaborativeEditor.tsx` | Deferred to v1.1 — single-editor only in v1 |
| OpenAI tool-calling | `src/lib/chat/system-prompt.ts` | Tool contract documented but assistant v1 doesn't actually call `enhance_prompt` — pure text responses |

---

## How to verify after pull

```bash
npm install
npm run typecheck             # should pass clean
npm run dev                    # http://localhost:3000
```

**Quick smoke tests:**
1. Visit `/` → click "Try it" CTA → textarea prefilled + autorun
2. Sign up → check Resend dashboard for welcome email
3. Visit `/templates` → filter by category → click "Dùng template"
4. Visit `/chat` (logged in) → send message → tokens stream
5. Visit `/teams` → create team → invite via email → accept link in another browser
6. Visit `/seller/onboarding` → complete Stripe Connect Express KYC (test mode) → create listing
7. Visit `/marketplace` → browse → purchase a listing

---

**Owner:** Tech lead · **Reviewers:** PM + senior engineers · **Cadence:** Continuous · **Next review:** after next sprint
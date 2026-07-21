# PrompTesseract — Tài liệu Dự án & Cơ sở dữ liệu

> **Tác giả:** PM lead · **Ngày:** 2026-07-07 · **Phiên bản:** 1.0
> **Trạng thái:** Live (production: https://promp-tesseract.vercel.app)
> **Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 3 · libSQL/Turso · iron-session · Google/GitHub OAuth · Gemini 2.5 Flash

---

## Phần 1 · Sơ đồ Quan hệ Thực thể (ERD)

### 1.1. Conceptual ERD — Mức tổng quan

Đây là sơ đồ mức cao, chỉ nêu các thực thể chính và mối quan hệ giữa chúng. Phù hợp để trình bày cho stakeholders không kỹ thuật.

```
                                   ┌──────────────────┐
                                   │      USER         │ ◀──── Nâng cấp gói (membership)
                                   │  (người dùng)    │
                                   └─────────┬────────┘
                                             │ owns
              ┌──────────────────────────────┼────────────────────────────────┐
              │                              │                                │
              │ 1:N                          │ 1:N                            │ 1:N
              ▼                              ▼                                ▼
     ┌────────────────┐         ┌─────────────────────┐         ┌──────────────────────┐
     │    PROMPT       │         │      TAG            │         │     FOLDER            │
     │ (bản tối ưu)   │ M:N ───▶│ (nhãn phân loại)    │         │ (thư mục tổ chức)    │
     └──────┬─────────┘         └─────────────────────┘         └──────────────────────┘
            │                                                                  │
            │ 1:1                                                                │
            ▼                                                                  │
   ┌────────────────────┐                                                       │
   │  ENHANCEMENT_RUN   │                                                       │
   │  (lần chạy AI)      │                                                       │
   └────────┬───────────┘                                                       │
            │                                                                   │
            │ 1:1                                                               │
            ▼                                                                   │
   ┌────────────────────┐                                                       │
   │   AI_RESPONSE      │                                                       │
   │ (kết quả từ LLM)   │                                                       │
   └────────────────────┘                                                       │
                                                                                 │
   ┌────────────────┐         ┌─────────────────────┐         ┌──────────────────────┐
   │   PAYMENT       │ 1:N ───▶│   SUBSCRIPTION      │ 1:1 ───▶│  PAYMENT_ACCOUNT      │
   │ (thanh toán)    │         │  (gói đăng ký)       │         │  (gateway metadata)    │
   └──────┬─────────┘         └─────────────────────┘         └──────────────────────┘
          │ 1:N
          ▼
   ┌────────────────────┐
   │   INVOICE          │
   │ (hóa đơn)          │
   └────────────────────┘
                                                                                 
   ┌────────────────┐         ┌─────────────────────┐                            
   │   AUDIT_LOG     │ ◀────  │  ACTOR (user hoặc   │                            
   │ (lịch sử)       │  ghi bởi│  admin)            │                            
   └────────────────┘         └─────────────────────┘                            
```

**Các thực thể chính (9):**
1. **User** — tài khoản người dùng (có thể nâng cấp gói)
2. **Prompt** — bản tối ưu do AI tạo ra
3. **Tag** — nhãn phân loại (nhiều-nhiều với Prompt)
4. **Folder** — thư mục tổ chức prompts
5. **EnhancementRun** — mỗi lần user bấm "Tối ưu prompt" tạo 1 record
6. **AIResponse** — output thô từ LLM
7. **Payment** — giao dịch thanh toán (PayOS, VietQR, or Casso)
8. **Subscription** — gói đăng ký (Free / Pro / Team)
9. **AuditLog** — log mọi hành động quan trọng (admin actions, oauth login, billing events)

---

### 1.2. Logical ERD — Mức chi tiết (với thuộc tính, khóa, ràng buộc)

Đây là sơ đồ mức chi tiết dùng cho việc triển khai database. Mỗi thực thể có đầy đủ thuộc tính với kiểu dữ liệu, khóa chính (PK), khóa ngoại (FK), và ràng buộc.

#### 1.2.1. Bảng `users`

Lưu thông tin tài khoản + quota token + role admin.

| Thuộc tính | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | INTEGER | **PK**, AUTOINCREMENT | Định danh duy nhất |
| `email` | TEXT | UNIQUE, NOT NULL | Email đăng nhập |
| `name` | TEXT | NULL | Tên hiển thị |
| `password_hash` | TEXT | NOT NULL | bcrypt hash |
| `role` | TEXT | NOT NULL, DEFAULT 'user' | `'user' \| 'admin'` |
| `tokens_used` | INTEGER | NOT NULL, DEFAULT 0 | Token đã dùng trong tháng |
| `tokens_quota` | INTEGER | NOT NULL, DEFAULT 50000 | Hạn mức token/tháng |
| `tokens_reset_at` | TEXT | NOT NULL | ISO date — thời điểm reset quota |
| `created_at` | TEXT | NOT NULL, DEFAULT now | ISO date |
| `updated_at` | TEXT | NOT NULL, DEFAULT now | ISO date |

**Ràng buộc nghiệp vụ:**
- Email phải duy nhất trong toàn hệ thống
- Khi tạo user mới qua OAuth, `password_hash` được set bằng random UUID hash (vì OAuth users không cần password)
- `role` mặc định là `'user'`, admin set qua env var `ADMIN_EMAILS`

---

#### 1.2.2. Bảng `subscriptions`

Lưu thông tin gói đăng ký (gateway-backed).

| Thuộc tính | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `user_id` | INTEGER | **PK**, FK → users.id | 1 user chỉ có 1 subscription |
| `plan` | TEXT | NOT NULL, DEFAULT 'free' | `'free' \| 'pro' \| 'team'` |
| `status` | TEXT | NOT NULL, DEFAULT 'active' | `'active' \| 'canceled' \| 'past_due' \| 'incomplete'` |
| `current_period_end` | INTEGER | NULL | Unix timestamp |
| `stripe_customer_id` | TEXT | NULL | LEGACY — retained for historical data compatibility; unused |
| `stripe_subscription_id` | TEXT | NULL | LEGACY — retained for historical data compatibility; unused |
| `updated_at` | TEXT | NOT NULL, DEFAULT now | ISO date |

**Quan hệ:** `users 1—1 subscriptions` (qua `user_id`)

---

#### 1.2.3. Bảng `prompts`

Lưu mỗi lần user tạo prompt mới (save từ enhance flow hoặc batch).

| Thuộc tính | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | INTEGER | **PK**, AUTOINCREMENT | |
| `user_id` | INTEGER | NOT NULL, **FK** → users.id ON DELETE CASCADE | Chủ sở hữu |
| `slug` | TEXT | UNIQUE, NOT NULL | URL slug (vd: `prompt-compiler-design`) |
| `original` | TEXT | NOT NULL | Prompt gốc user nhập |
| `enhanced` | TEXT | NOT NULL | Prompt đã tối ưu |
| `changes` | TEXT | NOT NULL | JSON array `[{what, why}]` |
| `quality` | TEXT | NOT NULL | JSON `{clarity, specificity, completeness, structure, effectiveness}` |
| `model` | TEXT | NOT NULL | `'claude-haiku' \| 'gpt-4o-mini' \| 'gemini-flash'` |
| `framework` | TEXT | NOT NULL | `'auto' \| 'costar' \| 'crispe' \| 'risen' \| 'ape'` |
| `language` | TEXT | NOT NULL | `'vi' \| 'en'` |
| `persona` | TEXT | NULL | Optional |
| `granularity` | TEXT | NULL | Optional |
| `output_format` | TEXT | NULL | Optional |
| `is_public` | INTEGER | NOT NULL, DEFAULT 0 | 0/1 boolean |
| `view_count` | INTEGER | NOT NULL, DEFAULT 0 | |
| `folder_id` | INTEGER | NULL, **FK** → folders.id ON DELETE SET NULL | Optional |
| `deleted_at` | TEXT | NULL | Soft delete timestamp |
| `created_at` | TEXT | NOT NULL, DEFAULT now | |

**Indexes:**
- `idx_prompts_user ON (user_id, created_at DESC)`
- `idx_prompts_public ON (is_public, created_at DESC)`

---

#### 1.2.4. Bảng `tags` (per-user labels)

| Thuộc tính | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | INTEGER | **PK**, AUTOINCREMENT | |
| `user_id` | INTEGER | NOT NULL, **FK** → users.id ON DELETE CASCADE | Tags theo user |
| `slug` | TEXT | NOT NULL | URL-friendly |
| `name` | TEXT | NOT NULL | Hiển thị |
| `color` | TEXT | DEFAULT 'gray' | Hex color |
| `created_at` | TEXT | NOT NULL, DEFAULT now | |

**Unique:** `(user_id, slug)` — mỗi user có tag slug riêng

---

#### 1.2.5. Bảng `prompt_tags` (junction — many-to-many)

| Thuộc tính | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `prompt_id` | INTEGER | **PK**, **FK** → prompts.id ON DELETE CASCADE | |
| `tag_id` | INTEGER | **PK**, **FK** → tags.id ON DELETE CASCADE | |

**Quan hệ:** `prompts M—N tags` (qua `prompt_tags`)

---

#### 1.2.6. Bảng `folders` (per-user organization)

| Thuộc tính | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | INTEGER | **PK**, AUTOINCREMENT | |
| `user_id` | INTEGER | NOT NULL, **FK** → users.id ON DELETE CASCADE | |
| `name` | TEXT | NOT NULL | |
| `slug` | TEXT | NOT NULL | |
| `color` | TEXT | DEFAULT 'gray' | |
| `created_at` | TEXT | NOT NULL, DEFAULT now | |

**Unique:** `(user_id, slug)`

---

#### 1.2.7. Bảng `vietqr_payments` (Vietnamese bank transfer tracking)

| Thuộc tính | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | INTEGER | **PK**, AUTOINCREMENT | |
| `user_id` | INTEGER | NOT NULL, **FK** → users.id ON DELETE CASCADE | |
| `plan` | TEXT | NOT NULL | `'pro' \| 'team'` |
| `amount_vnd` | INTEGER | NOT NULL | Số VND |
| `add_info` | TEXT | NOT NULL | Nội dung CK (vd: `PRO PO123456`) |
| `order_code` | TEXT | UNIQUE, NOT NULL | Mã đơn hàng duy nhất |
| `status` | TEXT | NOT NULL, DEFAULT 'pending' | `'pending' \| 'confirmed'` |
| `expires_at` | TEXT | NOT NULL | ISO date — QR hết hạn |
| `confirmed_by` | INTEGER | NULL | Admin user_id đã xác nhận |
| `confirmed_at` | TEXT | NULL | ISO date |
| `created_at` | TEXT | NOT NULL, DEFAULT now | |

**Indexes:** `idx_vietqr_status ON (status, created_at DESC)`

---

#### 1.2.8. Bảng `audit_log`

| Thuộc tính | Kiểu | Ràng buộc | Mô tả |
|---|---|---|---|
| `id` | INTEGER | **PK**, AUTOINCREMENT | |
| `actor_id` | INTEGER | NULL | User thực hiện |
| `actor_email` | TEXT | NULL | Email (backup nếu user bị xóa) |
| `action` | TEXT | NOT NULL | `'oauth_login'`, `'admin_role_change'`, `'vietqr_confirm'`, ... |
| `target_type` | TEXT | NOT NULL | `'user' \| 'prompt' \| 'system'` |
| `target_id` | TEXT | NULL | String ID |
| `metadata` | TEXT | NULL | JSON blob |
| `ip` | TEXT | NULL | IP address |
| `created_at` | TEXT | NOT NULL, DEFAULT now | |

**Indexes:** `idx_audit_target ON (target_type, target_id)`

---

#### 1.2.9. Sơ đồ quan hệ tổng thể (Logical ERD)

```
┌─────────────────────────────────────────────────────────────────┐
│                          USERS                                    │
│  id (PK)  email (UQ)  password_hash  role  tokens_used          │
│  tokens_quota  tokens_reset_at  created_at  updated_at           │
│  + name (NULL)                                                      │
└──────┬────────────┬──────────────┬──────────────┬─────────────────┘
       │ 1:1        │ 1:N          │ 1:N          │ 1:N
       │            │              │              │
       ▼            ▼              ▼              ▼
┌─────────────┐ ┌────────┐ ┌─────────────┐ ┌──────────────────┐
│SUBSCRIPTIONS│ │PROMPTS │ │   TAGS      │ │   VIETQR_PAYMENTS  │
│user_id (PK,FK)│ │id(PK) │ │id(PK)       │ │id(PK)             │
│plan status  │ │user_id │ │user_id (FK) │ │user_id (FK)        │
│current_     │ │slug(UQ)│ │slug  name   │ │plan amount_vnd    │
│period_end   │ │original│ │color        │ │add_info order_code │
│stripe_      │ │enhanced│ │created_at   │ │status expires_at  │
│customer_id  │ │changes │ └──────┬─────┘ │confirmed_by       │
│stripe_      │ │quality │        │ M:N    │confirmed_at       │
│subscription │ │model   │ ┌──────┴──────────┐ │created_at         │
│_id          │ │framework│ │  PROMPT_TAGS   │ │                   │
│updated_at   │ │language│ │prompt_id (PK,FK│ │                   │
└─────────────┘ │persona │ │tag_id  (PK,FK) │ └──────────────────┘
                │granular.│ └───────────────┘
                │output_  │
                │format   │ ┌─────────────────┐
                │is_public│ │   FOLDERS        │
                │view_cnt │ │id (PK)           │
                │folder_id│ │user_id (FK)      │
                │deleted_ │ │name slug color   │
                │at       │ │created_at        │
                │created_ └────────┬─────────┘
                │at        │      │ 1:N
                └──────────┼──────┘
                           │ folder_id (FK, ON DELETE SET NULL)

┌─────────────────┐
│   AUDIT_LOG      │  ← ghi lại mọi action quan trọng
│ id (PK)         │     (oauth, billing, admin actions, v.v.)
│ actor_id  actor_│
│ email  action   │
│ target_type     │
│ target_id  meta │
│ data  ip        │
│ created_at      │
└─────────────────┘
```

---

## Phần 2 · Tài liệu Dự án Tổng quan

### 2.1. Mục đích và Phạm vi Dự án

#### Mục đích (Why)

**Vấn đề thực tế:** Người dùng AI tools (ChatGPT, Claude, Gemini) thường viết prompt sơ sài — quá ngắn, thiếu context, không có persona, output format mơ hồ. Kết quả AI trả về cũng sơ sài tương xứng. Hầu hết user không biết về prompt engineering frameworks như CO-STAR, CRISPE, RISEN, APE.

**Giải pháp:** PrompTesseract là một **prompt compiler** — paste prompt thô vào, AI sẽ dùng framework phù hợp để viết lại thành prompt production-ready, kèm đánh giá 5 chiều (Clarity, Specificity, Completeness, Structure, Effectiveness) và giải thích từng thay đổi.

**Lợi ích cốt lõi:**
1. **Tăng chất lượng output AI** — prompt tốt hơn → response tốt hơn → user làm được nhiều việc hơn
2. **Tiết kiệm thời gian** — không phải tự học framework, không phải viết đi viết lại
3. **Cộng đồng học hỏi** — Gallery công khai các prompt hay để user khác học theo
4. **Hỗ trợ tiếng Việt** — toàn bộ UI, prompt mẫu, system prompt đều optimize cho tiếng Việt

#### Phạm vi (Scope)

**Trong phạm vi (in-scope):**
- ✅ Optimize prompt qua 4 framework: CO-STAR, CRISPE, RISEN, APE (auto-detect hoặc user chọn)
- ✅ Hỗ trợ 3 LLM: Gemini 2.5 Flash (free), Claude Haiku 4.5, GPT-4o mini (Pro+)
- ✅ Account system: email/password + Google OAuth + GitHub OAuth
- ✅ 3 gói: Free (50K tokens/tháng), Pro ($9/tháng, 1M tokens), Team ($29/user/tháng)
- ✅ PayOS + VietQR/Casso (Vietnamese bank transfer payments)
- ✅ Token quota tracking theo tháng, tự reset
- ✅ Public Gallery (community-driven)
- ✅ Save prompt + organize với Tags + Folders
- ✅ Test prompt ngay trong app với Magic Refine (AI tự sửa)
- ✅ Prompt Chaining (decompose prompt lớn thành sub-prompts)
- ✅ Image prompt enhancement (cho Midjourney/DALL-E)
- ✅ PWA install + offline support

**Ngoài phạm vi (out-of-scope):**
- ❌ Multi-tenant workspace (chưa — chỉ Team plan cơ bản)
- ❌ Marketplace bán prompt (có structure trong DB nhưng chưa build UI)
- ❌ A/B testing prompts (so sánh kết quả giữa 2 version)
- ❌ Direct integration vào ChatGPT/Claude API (BYOK thì OK nhưng proxy thì chưa)
- ❌ Mobile native app (PWA đủ dùng)
- ❌ Subscription analytics dashboard (admin chỉ thấy danh sách user, chưa có churn/MRR chart)

---

### 2.2. Mô tả Dự án

**PrompTesseract** là một AI-powered web app giúp người dùng tạo prompt chất lượng cao cho các AI tools khác (ChatGPT, Claude, Gemini, Midjourney, etc.). Ứng dụng kết hợp:

- **4 prompt engineering framework** (CO-STAR, CRISPE, RISEN, APE) — best practices từ cộng đồng prompt engineering
- **3 LLM provider** (Gemini, Claude, GPT) — fallback tự động nếu 1 provider fail
- **Subscription system** (PayOS + VietQR/Casso) — freemium model với quota theo tháng

- **Social features** (Gallery, Like) — community-driven

**Tech stack:**
- **Frontend:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 3 · Recharts
- **Backend:** Next.js API routes (Node.js runtime) · iron-session (auth) · Zod (validation)
- **Database:** libSQL (Turso production, SQLite local dev) — single source of truth
- **Payments:** PayOS + VietQR/Casso (Vietnamese bank transfer)

- **Auth:** Email/password (bcrypt) + Google OAuth 2.0 + GitHub OAuth
- **AI:** Multi-provider via `callWithFallback()` — try preferred, fall back to others on error
- **Hosting:** Vercel (auto-deploy from GitHub main)

**Lợi ích cho user:**
- ✨ Tăng chất lượng output AI 2-3x (theo feedback beta)
- 🚀 Tiết kiệm 10-15 phút mỗi lần viết prompt
- 📚 Học được framework chuẩn qua Gallery + explanation
- 🌏 Hoàn toàn tiếng Việt (UI + system prompt đều optimize cho tiếng Việt)
- 💰 Free tier đủ dùng cho cá nhân (50K tokens/tháng = ~50 prompt Gemini Flash)

---

### 2.3. Yêu cầu Chức năng (Functional Requirements)

Đánh số theo module để dễ truy xuất.

#### FR-1: Prompt Enhancement Core

| ID | Mô tả | Acceptance Criteria |
|---|---|---|
| FR-1.1 | User paste 1 prompt thô vào textarea | Validation: 1-4000 chars |
| FR-1.2 | Chọn framework (auto / CO-STAR / CRISPE / RISEN / APE) | Default `auto` |
| FR-1.3 | Chọn model AI (Gemini Flash / Claude Haiku / GPT-4o mini) | Free tier chỉ thấy Gemini Flash |
| FR-1.4 | Chọn ngôn ngữ output (Tiếng Việt / English) | Default `vi` |
| FR-1.5 | Chọn persona (general / expert / developer / marketer / teacher / analyst / creative / support) | Default `general` |
| FR-1.6 | Chọn granularity (minimal / moderate / rewrite) | Default `moderate` |
| FR-1.7 | Chọn output format (markdown / paragraph / bullet / numbered / table / json / code) | Default `markdown` |
| FR-1.8 | Click "Tối ưu prompt" → API call → hiển thị result | Response time < 30s |
| FR-1.9 | Result bao gồm: enhanced prompt + 3-7 changes + quality 5-dim score (0-100) | Schema validated server-side |
| FR-1.10 | Auto-save draft vào localStorage mỗi 600ms | Restored on next visit |

#### FR-2: Authentication

| ID | Mô tả |
|---|---|
| FR-2.1 | Email + password signup (bcrypt hash, 12 rounds) |
| FR-2.2 | Email + password login → set iron-session cookie (30-day TTL) |
| FR-2.3 | Google OAuth 2.0 (Authorization Code flow with state CSRF) |
| FR-2.4 | GitHub OAuth (same flow) |
| FR-2.5 | Logout → destroy session |
| FR-2.6 | Forgot password flow (email reset link) |
| FR-2.7 | Admin role set via `ADMIN_EMAILS` env var (auto-sync on login) |

#### FR-3: Subscription & Quota

| ID | Mô tả |
|---|---|
| FR-3.1 | Free plan: 50K tokens/month, 15 calls/day, Gemini Flash only |
| FR-3.2 | Pro plan: 1M tokens/month, 300 calls/day, all 3 models |
| FR-3.3 | Team plan: 10M tokens/month, 2000 calls/day, all 3 models |
| FR-3.4 | Token quota auto-resets ngày 1 hàng tháng |
| FR-3.5 | Per-user model gate (Free chỉ dùng được Gemini) |
| FR-3.6 | Per-IP rate limit cho anonymous users (15 enhance/day) |
| FR-3.7 | Per-user token limit (atomic UPDATE with WHERE guard) |
| FR-3.8 | Upgrade flow: PayOS webhook → success response → plan updates |
| FR-3.9 | Upgrade flow: VietQR → admin manually confirms → plan updates |
| FR-3.10 | (Removed) Mock upgrade was removed in favor of real payment only |

#### FR-4: Prompt Library

| ID | Mô tả |
|---|---|
| FR-4.1 | Save enhanced prompt to library (public or private) |
| FR-4.2 | Browse public Gallery (`/gallery`) |
| FR-4.3 | Filter Gallery by tag/framework |
| FR-4.4 | Tag prompts (free-form, per-user) |
| FR-4.5 | Organize prompts in Folders |
| FR-4.6 | Like prompts (community engagement) |
| FR-4.7 | View count tracking on public prompts |
| FR-4.8 | Publish/unpublish toggle |

#### FR-5: Advanced AI Features

| ID | Mô tả |
|---|---|
| FR-5.1 | Test prompt ngay trong app (gọi AI với prompt đã optimize) |
| FR-5.2 | Magic Refine (AI tự sửa prompt dựa trên feedback user) |
| FR-5.3 | Prompt Chaining (decompose prompt lớn thành sub-prompts) |
| FR-5.4 | Image prompt enhancement (cho Midjourney/DALL-E) |
| FR-5.5 | Batch Enhance (process nhiều prompt cùng lúc) |

#### FR-6: Admin

| ID | Mô tả |
|---|---|
| FR-6.1 | Admin role sync từ `ADMIN_EMAILS` env var |
| FR-6.2 | Admin: xem danh sách users + roles + token usage |
| FR-6.3 | Admin: chỉnh role user (user ↔ admin) |
| FR-6.4 | Admin: xem audit log |
| FR-6.5 | Admin: manually confirm VietQR payment |
| FR-6.6 | Admin: xem pending VietQR payments + order details |

---

### 2.4. Yêu cầu Phi chức năng (Non-Functional Requirements)

| NFR | Yêu cầu | Cách đo |
|---|---|---|
| **NFR-1: Performance** | Enhance API response < 30s (p95) | Vercel Analytics + custom timing |
| | Time to Interactive < 3s on 4G | Lighthouse |
| | Panel open/close animation 60fps | Chrome DevTools |
| **NFR-2: Scalability** | Support 10K MAU without code change | Turso auto-scales |
| | Token quota system survives 100K users | Indexed queries (idx_prompts_user) |
| **NFR-3: Security** | Passwords hashed với bcrypt (12 rounds) | bcrypt.hash |
| | OAuth uses state token (CSRF) | crypto.getRandomValues |
| | iron-session với `SESSION_PASSWORD` ≥ 32 chars | Env validation |
| | HTTPS only (Vercel enforces) | Strict-Transport-Security header |
| | CSP, X-Frame-Options, Referrer-Policy headers | Next.js middleware |
| | Backdrop filter sandboxing (clip-path + contain) | CSS audit |
| **NFR-4: Reliability** | API error rate < 0.1% | Vercel logs |
| | LLM fallback (try 2nd model if 1st fails) | `callWithFallback` |
| | Offline support via PWA | service-worker.ts |
| **NFR-5: Usability** | Mobile-first responsive (tested iPhone 12, Pixel 6) | Manual QA |
| | Bilingual (Vietnamese primary, English secondary) | i18n.ts |
| | Touch targets ≥ 44×44px (WCAG AAA) | UI audit |
| **NFR-6: Maintainability** | TypeScript strict mode | tsconfig |
| | ESLint + Prettier | npm run lint |
| | Component composition patterns (no boolean prop explosion) | Code review |
| **NFR-7: Observability** | Every API route logs errors to Vercel | try/catch |
| | Audit log for security-relevant events | audit_log table |
| **NFR-8: Compliance** | GDPR: data export + right to be forgotten | (planned) |
| | Payment compliance for hosted/local flows | Gateway operations |

---

### 2.5. Mô hình Dữ liệu (Data Model)

> Tham chiếu trực tiếp đến ERD ở **Phần 1**.

#### 2.5.1. Bảng chính (Core)

| Bảng | Mục đích | Owner | Quan hệ |
|---|---|---|---|
| `users` | Tài khoản + quota + role | Core | 1:N → prompts, tags, folders, vietqr_payments, subscriptions |
| `subscriptions` | Gateway plan metadata; legacy card-provider IDs retained but unused | Billing | 1:1 → users |
| `prompts` | Mỗi lần enhance = 1 row | Core | N:1 → users, N:1 → folders, M:N → tags |

#### 2.5.2. Bảng phụ (Auxiliary)

| Bảng | Mục đích | Có thể xóa? |
|---|---|---|
| `tags` | Labels per-user | Có (cascading delete OK) |
| `prompt_tags` | Junction M:N | Có |
| `folders` | Tổ chức prompts | Có |
| `vietqr_payments` | Track chuyển khoản VN | Sau 90 ngày |
| `audit_log` | Compliance + debug | Sau 1 năm |

#### 2.5.3. Indexes chiến lược

| Index | Mục đích | Query tối ưu |
|---|---|---|
| `users.email UNIQUE` | Login lookup | `WHERE email = ?` |
| `prompts.slug UNIQUE` | Gallery route | `WHERE slug = ?` |
| `idx_prompts_user (user_id, created_at DESC)` | "My prompts" page | `WHERE user_id = ? ORDER BY created_at DESC` |
| `idx_prompts_public (is_public, created_at DESC)` | Public Gallery | `WHERE is_public = 1 ORDER BY created_at DESC LIMIT 50` |
| `idx_vietqr_status (status, created_at DESC)` | Admin pending list | `WHERE status = 'pending'` |
| `idx_audit_target (target_type, target_id)` | Admin user actions log | `WHERE target_type = 'user' AND target_id = ?` |

#### 2.5.4. Storage estimates

Với 10K MAU, mỗi user tạo ~50 prompt/tháng, mỗi prompt ~5KB JSON:

- prompts: 10K × 50 = 500K rows/tháng × 5KB = 2.5GB/tháng
- users: 10K × 1KB = 10MB
- tags: 50K tags × 0.5KB = 25MB
- audit_log: 100K rows/tháng × 0.5KB = 50MB/tháng

**Total yearly:** ~30GB. Turso free tier: 9GB storage + 1B rows read → cần upgrade lên Scale ($29/mo) khi đạt ~4 tháng.

---

## Phần 3 · Sơ đồ & Tài liệu Liên quan

### 3.1. Data Flow Diagram (DFD) — Context level

```
┌──────────────┐                                                  ┌──────────────┐
│              │   1. Submit prompt                                │              │
│              ├─────────────────────────────────────────────────▶│              │
│   End User   │                                                  │  Next.js     │
│  (Browser)  │   2. Enhanced prompt + changes + quality          │  API Routes  │
│              │◀─────────────────────────────────────────────────┤  (Vercel)   │
│              │   3. HTTP-only session cookie (set)               │              │
│              │◀─────────────────────────────────────────────────┤              │
│              │   4. Subscribe → PayOS / VietQR webhook        │              │
│              ├─────────────────────────────────────────────────▶│              │
│              │                                                  │              │
│              │   5. Browse public gallery                        │              │
│              ├─────────────────────────────────────────────────▶│              │
│              │   6. List of public prompts (paginated)           │              │
│              │◀─────────────────────────────────────────────────┤              │
└──────────────┘                                                  └──────┬───────┘
                                                                        │
                                            ┌───────────────────────────┼────────────────┐
                                            │                           │                │
                                            ▼                           ▼                ▼
                                     ┌─────────────┐           ┌──────────────┐  ┌──────────────┐
                                     │  Turso DB   │           │   Gemini API  │  │ PayOS/Casso  │
                                     │  (libSQL)   │           │  (gemini-flash│  │ (webhooks)   │
                                     │             │           │   default)    │  │              │
                                     └─────────────┘           └──────────────┘  └──────────────┘
```

**Data flows chính:**

1. **Submit prompt** — User → API → DB save → Gemini API → DB read model
2. **Auth flow** — User → /api/auth/login → DB read user → set session cookie
3. **Subscribe** — User → `/api/billing/payos-checkout` or `/api/billing/vietqr-checkout` → gateway webhook → DB update plan
4. **Browse gallery** — User → /api/prompts?scope=public → DB read indexed → return
5. **OAuth login** — User → /api/auth/oauth/google → Google → exchange code → DB upsert user → set session

---

### 3.2. Use Case Diagram

```
                           ┌────────────────────────────────────┐
                           │  PrompTesseract System           │
                           │                                    │
  ┌────────┐                │   ┌──────────────────────────┐   │
  │        │  enhance       │   │  Optimize prompt          │   │
  │  User  ├───────────────▶│   │  (FR-1)                  │   │
  │        │                │   └──────────────────────────┘   │
  │        │                │   ┌──────────────────────────┐   │
  │        │  save          │   │  Save to library          │   │
  │        ├───────────────▶│   │  (FR-4.1)                │   │
  │        │                │   └──────────────────────────┘   │
  │        │                │   ┌──────────────────────────┐   │
  │        │  subscribe     │   │  Upgrade plan             │   │
  │        ├───────────────▶│   │  (FR-3.8/3.9/3.10)       │   │
  │        │                │   └──────────────────────────┘   │
  │        │                │   ┌──────────────────────────┐   │
  │        │  login         │   │  Login (email/oauth)     │   │
  │        ├───────────────▶│   │  (FR-2)                  │   │
  │        │                │   └──────────────────────────┘   │
  │        │                │   ┌──────────────────────────┐   │
  │        │  test prompt   │   │  Test enhanced prompt     │   │
  │        ├───────────────▶│   │  (FR-5.1)                │   │
  │        │                │   └──────────────────────────┘   │
  │        │                │   ┌──────────────────────────┐   │
  │        │  magic refine  │   │  AI auto-fix prompt       │   │
  │        ├───────────────▶│   │  (FR-5.2)                │   │
  └────────┘                │   └──────────────────────────┘   │
                           │                                    │
  ┌────────┐                │   ┌──────────────────────────┐   │
  │        │  login (oauth) │   │  Google/GitHub OAuth     │   │
  │        ├───────────────▶│   │  (FR-2.3/2.4)            │   │
  │        │                │   └──────────────────────────┘   │
  │        │  browse gallery│   │  Browse Gallery          │   │
  │        ├───────────────▶│   │  (FR-4.2)                │   │
  │        │                │   └──────────────────────────┘   │
  │        │  like prompt   │   │  Like public prompt      │   │
  │        ├───────────────▶│   │  (FR-4.6)                │   │
  │        │                │   └──────────────────────────┘   │
  │  Visitor│                │                                    │
  │ (anon) │                │                                    │
  └────────┘                │                                    │
                           │                                    │
  ┌────────┐                │   ┌──────────────────────────┐   │
  │        │  confirm pay  │   │  Confirm VietQR payment  │   │
  │ Admin  ├───────────────▶│   │  (FR-3.9)                │   │
  │        │                │   └──────────────────────────┘   │
  │        │  manage users │   │  View user list, change   │   │
  │        ├───────────────▶│   │  roles (FR-6)             │   │
  │        │                │   └──────────────────────────┘   │
  │        │  view audit   │   │  View audit log          │   │
  │        ├───────────────▶│   │  (FR-6.4)                │   │
  │        │                │   └──────────────────────────┘   │
  └────────┘                │                                    │
                           └────────────────────────────────────┘
```

**Actors chính:**
1. **User** (đã đăng nhập) — 6 use cases
2. **Visitor** (chưa đăng nhập) — 1 use case (browse gallery)
3. **Admin** — 3 use cases

---

### 3.3. System Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────────┐
│                          BROWSER (Client)                                │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐         │
│  │   Next.js  │  │   React    │  │  Tailwind  │  │   PWA SW   │         │
│  │  16 (RSC)  │  │    19      │  │     3      │  │            │         │
│  └────────────┘  └────────────┘  └────────────┘  └────────────┘         │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │  React Query (or SWR) for client cache  ·  Zod for validation   │   │
│  └────────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────────────┘
                                ▲ ▼ HTTPS
┌──────────────────────────────────────────────────────────────────────────┐
│                          VERCEL (Edge + Node)                              │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │  Middleware (proxy.ts): auth gates, CSP, security headers     │   │
│  └────────────────────────────────────────────────────────────────┘   │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │  App Router (RSC + API routes)                                │   │
│  │  /api/enhance, /api/test, /api/ai/*, /api/billing/*, etc.   │   │
│  │  Runtime: nodejs  ·  maxDuration: 30-120s                      │   │
│  └────────────┬─────────────────────────────────────┬──────────────┘   │
│               │                                     │                │
│  ┌────────────▼─────────────┐  ┌─────────────────▼──────────────┐   │
│  │  Iron-session (auth)     │  │  Payment gateway clients       │   │
│  │  Zod (validation)        │  │  (PayOS / Casso webhooks)       │   │
│  │  bcrypt (password hash)  │  └──────────────────────────────┘   │
│  └─────────────────────────┘                                       │
└──────┬─────────────────────────┬──────────────────────────┬──────────┘
       │                         │                          │
       ▼                         ▼                          ▼
┌──────────────┐  ┌────────────────────┐  ┌──────────────────┐
│   Turso     │  │  Gemini 2.5 Flash   │  │ PayOS / Casso    │
│  (libSQL)   │  │  Claude Haiku 4.5  │  │  (webhook →       │
│  Production │  │  GPT-4o mini      │  │   update plan)    │
│             │  │  (callWithFallback)  │  └──────────────────┘
│  ┌────────┐  │  ┌────────────────────┐                    │
│  │ users │  │  Anthropic SDK       │  ┌──────────────────┐
│  │ prompts│  │  OpenAI SDK         │  │  Google OAuth     │
│  │ subs  │  │  Google Generative  │  │  GitHub OAuth     │
│  │ tags  │  │  AI SDK             │  └──────────────────┘
│  └────────┘  └────────────────────┘
│                                                                          
│  ┌─────────────────┐                                                
│  │ Resend (email)  │  ← for password reset, welcome,          
│  └─────────────────┘    billing receipts                    
│                                                                          
│  ┌─────────────────┐                                                
│  │ Vercel Analytics│  ← performance + errors                 
│  └─────────────────┘                                                
└──────────────────────────────────────────────────────────────────────

  External:
  - GitHub (repo) ← Vercel auto-deploy on push to main
  - GitHub OAuth (auth provider)
  - Google OAuth (auth provider)
  - Google AI Studio (Gemini API)
  - Anthropic (Claude API)
  - OpenAI (GPT API)
  - PayOS / Casso (Vietnamese bank webhooks)
  - VietQR (bank-transfer QR flow)
```

**Các thành phần chính:**

| Layer | Tech | Responsibility |
|---|---|---|
| **Client** | Next.js 16 RSC + React 19 + Tailwind | UI rendering, client interactivity, PWA |
| **Edge/Server** | Vercel + Node API routes | Business logic, auth, billing, AI orchestration |
| **Auth** | iron-session + bcrypt + OAuth | Sessions, password hashing, third-party login |
| **Data** | Turso (libSQL) | Persistent storage, migrations, indexing |
| **AI** | Gemini / Claude / GPT with fallback | Prompt enhancement, metadata, test, refine |
| **Payments** | PayOS + VietQR/Casso | Vietnamese bank transfer payments |
| **Observability** | Vercel Analytics + audit_log | Performance, errors, compliance |

**Request flow example — Enhance:**
```
User clicks "Tối ưu"
   ↓
POST /api/enhance
   ↓
1. Auth check (iron-session)
2. Rate limit check (per-user token quota in users table)
3. Plan-based model gate (Free → Gemini only)
4. Build system prompt + user prompt
5. callWithFallback (try preferred → fallback)
6. Parse JSON response
7. Increment tokens_used atomically
8. Return EnhancedResponse JSON
   ↓
Client updates UI with enhanced + changes + quality
```

---

## Phần 4 · Phụ lục

### 4.1. Bảng ánh xạ: tính năng ↔ routes ↔ models

| Tính năng | Frontend route | API route | Model (Free) | Model (Pro+) |
|---|---|---|---|---|
| Optimize prompt | `/` (EnhanceWorkspace) | `/api/enhance` | gemini-flash | all 3 |
| Test prompt | `/` (TestButton) | `/api/test` | gemini-flash | all 3 |
| Generate metadata | EnhanceForm | `/api/ai/metadata` | gemini-flash | all 3 |
| Magic Refine | `/` (MagicRefine) | `/api/refine` | gemini-flash | all 3 |
| Prompt Chaining | `/prompts/chain` | `/api/chain` | gemini-flash | all 3 |
| Image enhance | `/prompts/image` | `/api/image-enhance` | gemini-flash | all 3 |
| Batch enhance | `/batch` | `/api/batch` | gemini-flash | all 3 |
| Signup | `/signup` | `/api/auth/signup` | — | — |
| Login | `/login` | `/api/auth/login` | — | — |
| OAuth Google | `/api/auth/oauth/google/callback` | — | — |
| OAuth GitHub | `/api/auth/oauth/github/callback` | — | — |
| Logout | (any page) | `/api/auth/logout` | — | — |
| Save prompt | (post-enhance) | `POST /api/prompts` | — | — |
| Browse gallery | `/gallery` | `GET /api/prompts?scope=public` | — | — |
| Like prompt | (gallery) | `POST /api/likes` | — | — |
| Upgrade | `/pricing` | `/api/stripe/checkout` or `/api/billing/upgrade` | — | — |
| Webhook | (Stripe callback) | `/api/stripe/webhook` | — | — |
| Confirm VietQR | `/admin/vietqr` | `/api/admin/billing/confirm-vietqr` | — | — |

### 4.2. Tech stack justifications

| Decision | Why |
|---|---|
| **Next.js 16 App Router** | RSC + streaming + built-in API routes = less moving parts than separate frontend/backend |
| **libSQL/Turso** | SQLite-compatible API + Turso cloud = portable (can run locally or in cloud) + low ops cost |
| **iron-session** | Stateless JWTs are simpler but stateful sessions allow immediate revocation + less DB churn |
| **bcrypt** | Industry standard, slow by design (good for password hashing) |
| **Tailwind 3** | Utility-first = fast iteration; small CSS bundle via PurgeCSS |
| **No state management lib** | React Server Components + URL state + Server Actions covers 90% of needs; adding Redux/Zustand would be premature |
| **Zod** | Single source of truth for types (TS) + runtime validation |
| **Google AI Studio SDK** | Cheapest Gemini Flash, generous free tier, official SDK |
| **Stripe** | Industry standard, hosted Checkout (PCI scope SAQ A) + Customer Portal for self-service |
| **VietQR (planned)** | Vietnamese standard, no merchant account needed, works with all major bank apps |
| **Vercel** | Best Next.js DX, edge + Node hybrid runtime, auto-deploy from Git |

### 4.3. Future roadmap (3 tháng tới)

| Quarter | Item | Priority |
|---|---|---|
| Q3 2026 | Mobile app (React Native + Expo) | P1 |
| Q3 2026 | Prompt marketplace (bán/cài prompt từ community) | P1 |
| Q3 2026 | A/B testing prompts (so sánh 2 version) | P2 |
| Q4 2026 | BYOK (Bring Your Own Key) cho all plans | P1 |
| Q4 2026 | Casso webhook tự động confirm VietQR | P1 |
| Q4 2026 | Stripe Tax (auto VAT) | P2 |
| Q1 2027 | SOC 2 compliance | P2 |
| Q1 2027 | Admin analytics dashboard (MRR, churn, LTV) | P2 |
| Q1 2027 | Multi-tenant team workspace (shared folders, RBAC) | P3 |

### 4.4. Open questions

| # | Question | Status |
|---|---|---|
| 1 | Should we support image generation directly (DALL-E) or just prompt optimization? | Decided: prompt optimization only |
| 2 | Pricing for Team plan ($29/user/month) — is that competitive? | Need market research |
| 3 | Do we need a "Prompt Version Control" feature (track iterations)? | Postponed to Q1 2027 |
| 4 | GDPR compliance — do we need Data Processing Agreement? | Pending legal review |
| 5 | Should we localize beyond Vietnamese/english (zh, ja, ko)? | Postponed — focus on VI first |

---

## Phần 5 · Changelog tài liệu

| Date | Version | Author | Changes |
|---|---|---|---|
| 2026-07-07 | 1.0 | PM lead | Initial document — ERD, project overview, DFD, Use Case, System Architecture |

---

> **Tài liệu này là nguồn sống (living document).** Cập nhật khi:
> - Thêm/sửa/xóa bảng DB
> - Thêm module tính năng mới
> - Thay đổi tech stack
> - Thay đổi pricing/plan
> - Pivot business model

> **Owner:** PM lead · **Reviewers:** Tech lead + Senior engineers · **Cadence:** Update mỗi sprint (2 tuần) hoặc khi có breaking change

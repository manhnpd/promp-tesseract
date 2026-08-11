# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**PrompTesseract** — Next.js 16 app (React 19, App Router, TypeScript, Tailwind) that takes a short user prompt, sends it to an LLM, and rewrites it as a production-ready prompt using one of four frameworks (CO-STAR / CRISPE / RISEN / APE) plus an `auto` mode. Result includes a 5-dimension quality score, a visual diff, per-change explanations, and a "test against model" button.

UI copy is bilingual (Vietnamese primary, English secondary). Tailwind theme is HSL-CSS-variable based with a dark-mode toggle (`darkMode: 'class'` in `tailwind.config.ts`). `<html lang="vi">`.

## Commands

```bash
npm install            # install deps (Node 20+)
cp .env.example .env.local   # at minimum, set ONE provider API key

npm run dev            # next dev (port 3000)
npm run build          # next build
npm run start          # next start (after build)
npm run lint           # eslint . (flat config, eslint.config.mjs, ESLint 9)
npm run typecheck      # tsc --noEmit (excludes drizzle/ — see Persistence)

npm test               # vitest run (one-shot)
npm run test:watch     # vitest (watch mode)
npm run test:coverage  # vitest run --coverage (v8, covers src/lib/**)
npm run test:db        # drizzle schema-consistency + migration-apply tests only

npm run db:gen         # drizzle-kit generate for BOTH sqlite + pg
npm run db:studio      # drizzle-kit studio (web UI for live DB)
npm run db:diff        # drizzle-kit pull --print (introspect live DB)
npm run db:up          # docker compose up -d   (local Postgres at :5432)
npm run db:down        # docker compose down

# Standalone scripts (run with tsx, do not commit the .db artifacts)
npx tsx scripts/init-dev-db.ts          # apply current schema to ./data/app.db
npx tsx scripts/list-tables.ts          # print tables in the active DB
npx tsx scripts/templates-backfill.ts   # one-off template metadata backfill
```

Tests use **Vitest** (`vitest.config.ts`), `environment: 'node'`, `@` alias mirrored from tsconfig. Files matching `src/**/*.test.ts(x)` and `drizzle/**/*.test.ts` run; `page.tsx` / `*Page.tsx` are excluded. Existing suites are unit tests over `src/lib/**` (subscriptions, payment/*, teams/acl, templates-*) plus drizzle schema tests. Run one file with `npx vitest run src/lib/payment/vnpay.test.ts`, or filter by name with `npx vitest run -t "quota"`. `vitest.setup.ts` is the place for global test setup (currently empty). Before committing, run `npm run typecheck && npm run lint && npm test` and exercise the affected route in `npm run dev`.

## Required environment

LLM keys (set **at least one** of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`) — the app refuses to serve `/api/enhance` otherwise.

`DEFAULT_MODEL` selects the preferred provider. Note: the env default and the in-code fallbacks are not perfectly consistent — `provider.ts` falls back to `'gemini-flash'` while `enhance/route.ts` falls back to `'claude-haiku'` if `DEFAULT_MODEL` is unset. Set it explicitly to avoid surprises.

`SESSION_PASSWORD` (32+ chars) is required for `iron-session` in production. `CRON_SECRET` must be set in production for `/api/cron/*` (Bearer-auth; dev calls allowed when unset). `DATABASE_DIALECT` (`sqlite` | `pg`) selects the Drizzle backend — defaults to `sqlite`. See `.env.example` for the full list (`TURSO_DATABASE_URL`, `ADMIN_EMAILS`, optional `UPSTASH_REDIS_REST_URL`/`TOKEN`, `EMAIL_PROVIDER_KEY`, OAuth client IDs/secrets, Stripe keys, VietQR config, VNPay/MoMo/SePay credentials).

`.env.example` ships with a real-looking Google API key — rotate it before publishing the repo anywhere public.

## Request flow for `/api/enhance`

`src/app/api/enhance/route.ts` is the core endpoint. The route exports `runtime = 'nodejs'` and `maxDuration = 30`. Its pipeline:

1. **Identify caller** — `dataGetUser()` reads the `iron-session` cookie (also accepts any `-auth-token` cookie for Supabase pattern). The split below decides which limits apply.
2. **Limits** —
   - **Anonymous**: per-IP rate limit (`src/lib/ratelimit.ts`), 15 calls / 24h, via Upstash Redis when configured, else in-memory `Map`.
   - **Authenticated**: per-account token quota + daily call limit via `src/lib/subscriptions.ts` (free: 50k tokens/mo + 15 calls/day; pro: 1M + 300/day; team: unlimited + 2000/day). Monthly reset.
   - Authenticated users also get `X-Token-Used` / `X-Token-Quota` / `X-Token-Remaining` response headers.
3. **Validate body** — `prompt` required, max 4000 chars.
4. **Plan-based model gate** (`src/lib/ai-gate.ts`) — anonymous + free users are silently downgraded to `gemini-flash`; paid users can pick any `AIModel`. Downgrade with no `model` field falls back to `gemini-flash`; downgrade with a non-flash request returns `401 login_required` or `403 model_locked` and the route short-circuits. **Always call `enforceModelGate(body.model)` before doing the LLM call.**
5. **Sensitive-data scan** — non-blocking; sets `X-Sensitive-Warning: 1` response header when API keys / emails / private keys / phones are detected. The user can still submit.
6. **Cache check** (`src/lib/cache.ts`) — sha256 of `prompt + model + framework + granularity + language + outputFormat + persona`. In-memory `Map`, 24h TTL, capped at ~5000 entries. Returns `X-Cache: HIT` on hit. Cache hits **don't** consume token quota.
7. **Build prompts** (`src/lib/prompts/enhance-system.ts`) — `buildEnhanceSystemPrompt()` produces a long instruction string enforcing a strict JSON schema (`enhanced`, `changes[].{what,why}`, `quality.{clarity,specificity,completeness,structure,effectiveness}`). `parseEnhanceResponse()` is defensive — strips ```json fences, throws human-readable errors that surface as `502 parse_failed`.
8. **LLM call with fallback** (`src/lib/ai/provider.ts`) — tries the preferred model first, then walks `FALLBACK_ORDER = ['claude-haiku', 'gpt-4o-mini', 'gemini-flash']`. Skips providers whose env key is missing. Retries on transient errors (429 / quota / 5xx / "unavailable" / `truncated_max_tokens`); surfaces non-recoverable errors immediately (input / schema / invalid).
9. **Persist to cache**, consume tokens for authenticated users, return the `EnhanceResponse`.

A `GET /api/enhance` returns a cheap health check `{ status, endpoint, timestamp }`.

## AI provider layer (`src/lib/ai/`)

- `claude.ts`, `openai.ts`, `gemini.ts` — thin wrappers around each SDK, each exporting `call*(msg, model)` returning `{ text, inputTokens, outputTokens, model }`.
- `provider.ts` — the only thing routes should call. `callWithFallback({ system, user, preferredModel? })`.
- Gemini SDKs return model IDs that may include `"lite"` or `"2-5"` — `provider.ts` normalizes them back to `'gemini-flash'` before returning. If you add a new provider, follow that pattern.

When adding a new provider: implement `call*`, add an entry to `FALLBACK_ORDER`, add an `AIModel` union member in `src/lib/types.ts`, and add an `envAvailable` case. Then add the new provider's API host to the CSP `connect-src` list in `src/middleware.ts`.

## Persistence — three layers, keep them straight

The codebase is mid-migration from hand-written SQL to Drizzle ORM. There are **two parallel backends** and **one enforced import boundary**:

1. **Legacy libSQL/Turso layer** — `src/lib/db.ts`. If `TURSO_DATABASE_URL` is set, uses libSQL over HTTP; otherwise creates `./data/app.db` (gitignored) and runs `ensureSchema` / `ensureBillingSchema` on first call. Exports `queryOne / queryAll / queryRun`. Still in active use for auth (`data.ts`), billing (`repos/payment.ts`), audit (`repos/audit.ts`), and session tables — these wrote SQL long before Drizzle arrived and have not been ported.
2. **Drizzle ORM layer** — `src/lib/db/` directory:
   - `index.ts` exports `getDialect()` (reads `DATABASE_DIALECT`, defaults to `sqlite`) and `getDb()` (returns either `client.sqlite` or `client.pg`).
   - `schema.sqlite.ts` + `relations.sqlite.ts` define the SQLite schema.
   - `schema.pg.ts` + `relations.pg.ts` define the Postgres schema.
   - `schema.types.ts` holds the shared TS types.
   - `errors.ts` defines `RepoError` + `asRepoError()` — every repo throws these so callers can distinguish infra vs domain failures.
   - Migrations live in `drizzle/migrations.sqlite/` and `drizzle/migrations.pg/` (gitignored generation target — but currently committed for reproducibility). Note `drizzle/` is **excluded** from `tsconfig.json`, so `npm run typecheck` does not validate SQL / generated `schema.ts`. Run `npm run test:db` to check schema consistency instead.
3. **Repo boundary** — `src/lib/repos/`. **This is the only place outside `src/lib/db/` allowed to import the Drizzle schema directly.** ESLint (`eslint.config.mjs`) enforces a `no-restricted-imports` rule that bans `@/lib/db/schema.sqlite`, `@/lib/db/schema.pg`, `@/lib/db/relations.*` from anywhere else (API routes, server components, scripts). Application code must call a repo function. Existing repos: `audit.ts`, `auth.ts`, `email.ts`, `like.ts`, `payment.ts`, `prompt.ts`, `session.ts`, `subscription.ts`, `team.ts`, `template.ts`, `user.ts`. They bridge the legacy `queryAll/queryOne/queryRun` API and the new Drizzle path.

**Before adding new schema tables:** write the schema in **both** `schema.sqlite.ts` and `schema.pg.ts`, run `npm run db:gen` (generates migrations for both), commit the generated SQL, then add a repo function and call it from your route.

`src/lib/data.ts` is a separate auth/session façade that wraps `db.ts` directly (legacy SQL path); it has its own `dataSignUp / dataSignIn / dataGetUser / …` exports. Read-side helper `src/lib/admin-queries.ts` still uses raw SQL against the legacy libSQL path (admin aggregate stats — not yet ported to Drizzle). All Phase A re-export shims (`queries.ts`, `community-queries.ts`, `taxonomy.ts`, `audit.ts`, `templates-analytics.ts`, `api-keys.ts`, `subscriptions.ts`) were deleted in batches 16–24 once their last callers moved to the repos.

The `supabase/schema.sql` Postgres schema (with RLS policies and `on_auth_user_created` trigger) is **not** wired into the active DB — it exists for the hosted auth + gallery feature on a separate deployment.

## Middleware (`src/middleware.ts`)

Edge middleware applies CSP, HSTS, X-Frame-Options, etc., to every response, and gates these paths:

- Pages: `/settings`, `/dashboard`, `/batch` (and subpaths)
- API prefixes: `/api/prompts/private`, `/api/v1/keys`

Unauthenticated requests redirect to `/login?next=<path>`. Detection looks for either a `pt_session` cookie or any `-auth-token` cookie (Supabase pattern). The CSP `connect-src` is locked to Anthropic + OpenAI + Google Gemini hosts — any new provider needs an explicit allowlist entry here.

## Subsystems worth knowing

These live alongside the enhance pipeline and are easy to miss:

- **Subscriptions + token quota** (`src/lib/subscriptions.ts`) — plan lookup, monthly quota, idempotent schema migrations. Imported by every AI route via `getUserPlan / getTokenUsage / tryConsumeTokens / dailyLimit`.
- **AI gate** (`src/lib/ai-gate.ts`) — `enforceModelGate()` decides which model the request may use; called by every AI route before the LLM call.
- **Cron** (`src/app/api/cron/*`) — protected by `Authorization: Bearer ${CRON_SECRET}`. Routes are unprotected in dev when the secret is unset.
- **Payments** — Stripe (`/api/stripe/*`) is the international-card path. Vietnamese gateways live in `src/lib/payment/` (`momo.ts`, `vnpay.ts`, `sepay.ts`) with shared `guards.ts` and `fee.ts`, driven through `/api/payment/*`; each has a co-located `*.test.ts`. VietQR (`ENABLE_VIETQR=true`) is the bank-transfer fallback with admin manual confirmation via `/api/admin/billing/confirm-vietqr`. The mock-payment gateway was removed in Phase Polish — only real payment paths remain. When touching a gateway, update its test alongside the code.
- **Teams** — `src/lib/teams/` (`acl.ts` access control with tests, `activity.ts` audit trail); routes under `/api/teams/*`. Team plan grants unlimited tokens (see subscriptions).
- **Templates / marketplace** — a browsable prompt-template gallery: `src/lib/templates-*.ts` (`-meta`, `-similar`, `-analytics`, `-helpers`) + `src/lib/marketplace/`, UI in `src/components/templates/` and `src/components/marketplace/`, routes under `/api/templates/*` and `/api/marketplace/*`. `scripts/templates-backfill.ts` backfills template metadata.
- **OAuth** — Google + GitHub via `src/lib/oauth.ts`; callback routes under `/api/auth/oauth/{google,github}/callback`. Unconfigured providers show a friendly error on click rather than 500-ing.
- **PWA** — `manifest.webmanifest` plus `ServiceWorkerRegistrar` mounted in `src/app/layout.tsx`. See `src/components/pwa/`.
- **i18n** — `src/lib/i18n.ts` plus bilingual copy throughout the UI (Vietnamese primary, English secondary). The system prompt for `language: 'vi'` instructs the model to reply in Vietnamese; `language: 'en'` is the only other option (`Language = 'vi' | 'en'`).

## Frontend structure

- `src/components/EnhanceWorkspace.tsx` — client-side orchestrator. Owns the `EnhanceResponse` state, persists the last 10 results to `localStorage` (`prompt_optimizer_history`), and supports `?share=<enhanced>` URL restoration. Renders `<EnhanceForm>` then conditional `<EnhanceResult>`.
- `src/components/enhance/*` — presentational children of the workspace (`EnhanceForm`, `EnhanceControls`, `EnhanceResult`, `DiffView`, `ExplainPanel`, `QualityScore` radar via `recharts`, `TestButton`, `SavePublishMenu`, `MagicRefine`, `Select`).
- `src/components/landing/*` — marketing sections (`Header`, `Hero`, `Features`, `HowItWorks`, `Footer`) consumed by `src/app/page.tsx` (the home page IS the editor; landing sections are above and below the workspace).
- Other component subdirectories mirror the route map: `admin/`, `api/`, `auth/`, `batch/`, `billing/`, `community/`, `dashboard/`, `pricing/`, `prompts/`, `pwa/`, `settings/`, `ui/` (generic primitives — `Toast`, `CookieConsent`, `ThemeToggle`, `MobileMenu`, `RelativeTime`, `Skeleton`).

## Route map (`src/app/`)

- **Public marketing/SEO**: `page.tsx`, `about/`, `pricing/`, `docs/`, `gallery/`, `prompts/`, `for/`, `u/[slug]/`, `privacy/`, `terms/`.
- **Auth**: `login/`, `signup/`, `forgot-password/`, `reset-password/`, `logout/`.
- **Gated**: `dashboard/`, `settings/`, `batch/`, `admin/`.
- **API**: `enhance/` (core, GET=health/POST=enhance), `test/`, `image-enhance/`, `refine/`, `chain/` (prompt chaining), `auth/*`, `prompts/` (public) and `prompts/private/` (gated), `v1/keys/` (gated), `stripe/`, `billing/`, `cron/` (Bearer-gated), `admin/`, `likes/`, `community/`, `health/`.

## Shared types (`src/lib/types.ts`)

`AIModel`, `Framework`, `Granularity`, `Language`, `OutputFormat`, `Persona` are the canonical enums. Both `EnhanceRequest` and `EnhanceResponse` live here — the API route, the system-prompt builder, the response parser, and the frontend all import from this single file. Add a new framework/granularity/persona here first, then extend `enhance-system.ts` lookup tables.

## Docs

`docs/` holds bilingual design docs worth consulting before schema or architecture work: `docs/architecture/01-overview.md` (project overview, FR/NFR), `docs/database/01-erd.md` + `02-schema.md` (ERD with Mermaid diagrams and raw DDL reference), and `docs/decisions/` (architecture decision log). `docs/README.md` is the index.

## Path alias

`@/*` resolves to `./src/*` (see `tsconfig.json`). Use it for all imports.

## Conventions worth knowing

- All API routes declare `export const runtime = 'nodejs'` (default) or omit it; do not switch to edge — `iron-session` and the better-sqlite3-style driver need Node.
- `next.config.mjs` sets `experimental.serverActions.bodySizeLimit: '2mb'` for batch uploads.
- Cache key includes `persona` and `outputFormat` — changing those parameters in the UI misses cache as expected, but do not remove fields from the key without considering stale hits.
- Vietnamese is the default language for the enhance response unless `language: 'en'` is passed.
- Repo functions must throw `RepoError` (from `@/lib/db/errors`) for any DB-side failure — wrap raw errors via `asRepoError()` so callers can distinguish infra failures from domain errors.
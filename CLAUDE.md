# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Prompt Optimizer** — Next.js 16 app (React 19, App Router, TypeScript, Tailwind) that takes a short user prompt, sends it to an LLM, and rewrites it as a production-ready prompt using one of four frameworks (CO-STAR / CRISPE / RISEN / APE). Result includes a 5-dimension quality score, a visual diff, per-change explanations, and a "test against model" button.

UI copy is bilingual (Vietnamese primary, English secondary). Tailwind theme is HSL-CSS-variable based with a dark-mode toggle (`darkMode: 'class'` in `tailwind.config.ts`).

## Commands

```bash
npm install            # install deps (Node 20+)
cp .env.example .env.local   # at minimum, set ONE provider API key

npm run dev            # next dev (port 3000)
npm run build          # next build
npm run start          # next start (after build)
npm run lint           # next lint (ESLint, eslint-config-next 15)
npm run typecheck      # tsc --noEmit
```

There is **no test script** in `package.json`. Verify changes by running `npm run typecheck && npm run lint` and exercising the affected route in `npm run dev`.

## Required environment

At least one of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` must be set — the app refuses to serve `/api/enhance` otherwise. `DEFAULT_MODEL` (default `gemini-flash`) selects the preferred provider. `SESSION_PASSWORD` (32+ chars) is required for `iron-session` in production. See `.env.example` for the full list (`TURSO_DATABASE_URL`, `ADMIN_EMAILS`, optional `UPSTASH_REDIS_REST_URL`/`TOKEN`, `EMAIL_PROVIDER_KEY`).

## Architecture

### Request flow for `/api/enhance`

`src/app/api/enhance/route.ts` is the core endpoint. Its pipeline is:

1. **Rate limit** (`src/lib/ratelimit.ts`) — per-IP, 15 calls / 24h by default. Uses Upstash Redis when `UPSTASH_REDIS_REST_URL`+`TOKEN` are set, otherwise in-memory `Map`.
2. **Validate body** — `prompt` required, max 4000 chars.
3. **Sensitive-data scan** — non-blocking; sets `X-Sensitive-Warning` response header when API keys / emails / private keys / phones are detected. The user can still submit.
4. **Cache check** (`src/lib/cache.ts`) — sha256 of `prompt + model + framework + granularity + language + outputFormat + persona`. In-memory `Map`, 24h TTL, capped at ~5000 entries. Returns `X-Cache: HIT` on hit.
5. **Build prompts** (`src/lib/prompts/enhance-system.ts`) — `buildEnhanceSystemPrompt()` produces a long instruction string enforcing a strict JSON schema (`enhanced`, `changes[].{what,why}`, `quality.{clarity,specificity,completeness,structure,effectiveness}`). `parseEnhanceResponse()` is defensive — strips ```json fences, throws human-readable errors that surface as `502 parse_failed`.
6. **LLM call with fallback** (`src/lib/ai/provider.ts`) — tries `preferredModel` first, then walks `FALLBACK_ORDER = ['claude-haiku', 'gpt-4o-mini', 'gemini-flash']`. Skips providers whose env key is missing. Retries on transient errors (429/quota/5xx/"unavailable"); surfaces non-recoverable errors immediately (input/schema issues).
7. **Persist to cache** and return the `EnhanceResponse`.

### AI provider layer (`src/lib/ai/`)

- `claude.ts`, `openai.ts`, `gemini.ts` — thin wrappers around each SDK, each exporting a `call*(msg, model)` returning `{ text, inputTokens, outputTokens, model }`.
- `provider.ts` — the only thing routes should call. `callWithFallback({ system, user, preferredModel? })`.

When adding a new provider: implement `call*`, add an entry to `FALLBACK_ORDER`, add an `AIModel` union member in `src/lib/types.ts`, and add an `envAvailable` case.

### Persistence

Two coexisting paths; do not mix:

- **Local / Turso (libSQL)** — `src/lib/db.ts`. If `TURSO_DATABASE_URL` is set, uses libSQL; otherwise creates `./data/app.db` (gitignored) and auto-runs schema on first call (`ensureSchema`). Exports `queryOne / queryAll / queryRun`. Default backend.
- **Supabase** — `supabase/schema.sql` is the full Postgres schema with RLS policies and an `on_auth_user_created` trigger that mirrors `auth.users` → `public.profiles`. Used for the hosted auth + gallery features.

User-facing session is `iron-session` (`src/lib/auth.ts`, cookie `po_session`, 30-day TTL). `requireUser()` throws — wrap server components/routes that need auth.

### Middleware (`src/middleware.ts`)

Edge middleware applies a CSP, HSTS, X-Frame-Options, etc., and gates these paths:

- Pages: `/settings`, `/dashboard`, `/batch` (and subpaths)
- API prefixes: `/api/prompts/private`, `/api/v1/keys`

Unauthenticated requests redirect to `/login?next=<path>`. Detection looks for either a `po_session` cookie or any `-auth-token` cookie (Supabase pattern).

### Frontend structure

- `src/components/EnhanceWorkspace.tsx` — client-side orchestrator. Owns the `EnhanceResponse` state, persists the last 10 results to `localStorage` (`prompt_optimizer_history`), and supports `?share=<enhanced>` URL restoration. Renders `<EnhanceForm>` then conditional `<EnhanceResult>`.
- `src/components/enhance/*` — presentational children: `EnhanceForm`, `EnhanceControls`, `EnhanceResult`, `DiffView`, `ExplainPanel`, `QualityScore` (radar chart via `recharts`), `TestButton`, `SavePublishMenu`, `MagicRefine`, `Select`.
- `src/components/landing/*` — marketing sections (`Header`, `Hero`, `Features`, `HowItWorks`, `Footer`) consumed by `src/app/page.tsx` (the home page IS the editor; landing sections are above and below the workspace).
- `src/components/ui/*` — generic primitives (`Toast`, `CookieConsent`, `ThemeToggle`, `MobileMenu`, `RelativeTime`, `Skeleton`).
- `src/app/layout.tsx` mounts `ToastProvider`, `ServiceWorkerRegistrar`, and `CookieConsent` globally. `<html lang="vi">`.

### Route map (`src/app/`)

- **Public marketing/SEO**: `page.tsx`, `about/`, `pricing/`, `docs/`, `gallery/`, `prompts/`, `for/`, `u/[slug]/`, `privacy/`, `terms/`.
- **Auth**: `login/`, `signup/`, `forgot-password/`, `reset-password/`, `logout/`.
- **Gated**: `dashboard/`, `settings/`, `batch/`, `admin/`.
- **API**: `enhance/` (core), `test/` (run a prompt directly), `auth/{login,signup,logout,me,...}`, `prompts/`, `prompts/private/`, `v1/keys/`, `stripe/`, `billing/`, `chain/` (prompt chaining), `image-enhance/`, `refine/`, `likes/`, `community/`, `health/`.

### Shared types (`src/lib/types.ts`)

`AIModel`, `Framework`, `Granularity`, `Language`, `OutputFormat`, `Persona` are the canonical enums. Both `EnhanceRequest` and `EnhanceResponse` live here — the API route, the system-prompt builder, the response parser, and the frontend all import from this single file. Add a new framework/granularity/persona here first, then extend `enhance-system.ts` lookup tables.

## Path alias

`@/*` resolves to `./src/*` (see `tsconfig.json`). Use it for all imports.

## Conventions worth knowing

- All API routes declare `export const runtime = 'nodejs'` (default) or omit it; do not switch to edge — `iron-session` and the better-sqlite3-style driver need Node.
- `/api/enhance` uses `export const maxDuration = 30` (seconds) — Vercel function-config hint.
- `next.config.mjs` sets `experimental.serverActions.bodySizeLimit: '2mb'` for batch uploads.
- Cache key includes `persona` and `outputFormat` — changing those parameters in the UI misses cache as expected, but do not remove fields from the key without considering stale hits.
- The `AIModel` union in `types.ts` is the source of truth; Gemini SDK returns model IDs that may include `"lite"` or `"2-5"` — `provider.ts` normalizes them back to `'gemini-flash'` before returning.
- Vietnamese is the default language for the enhance response unless `language: 'en'` is passed. The system prompt for `'vi'` instructs the model to reply in Vietnamese.
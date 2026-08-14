# Handoff — PrompTesseract Project

**Date:** 2026-08-15
**Branch:** `main`
**Production URL:** https://promp-tesseract-5k18jai69-manhnpds-projects.vercel.app (latest deploy — changes per push)
**Status:** All 5 phases of the PDF roadmap complete + deferred items shipped. Theme toggle fully fixed.

## What's running in production

| Component | Status |
|---|---|
| **Database** | Drizzle (SQLite primary, Postgres mirror) — `db.ts` deleted 2026-08-13 |
| **API routes** | All migrated; `/api/enhance`, `/api/chain`, `/api/test`, `/api/stripe/*`, `/api/cron/*` |
| **AI providers** | Gemini (working), OpenAI (configured), Claude via Minimax `api.minimax.io` (configured) |
| **Payments** | 5 VN gateways (momo, vnpay, sepay, payos, casso) + Stripe scaffold |
| **Cron jobs** | All daily (Hobby plan limit) — webhook-fail-rate, ai-cost-alert, dunning-run, quota-warning, weekly-digest, issue-monthly-invoices, usage-alert |
| **Build** | `✓ Compiled successfully` (last verified) |
| **Tests** | 356 passing, 4 skipped |
| **Typecheck** | Clean |
| **Lint** | 0 errors (232 warnings, all pre-existing) |

## What was done in this session

### Phase A→E + deferred (29 commits, ~88 ahead of main)

| Phase | Work |
|---|---|
| **A — Foundation** | Drizzle migration, `db.ts` deleted, all repos ported, CronSecret hardened, repo coverage ≥80% |
| **B — Monitoring** | Sentry source maps + release tagging, `/api/health` AI live probe, AI cost dashboard + daily budget alert |
| **C — Growth** | `/api/chain` productized (17 tests + i18n fix), `/for/[topic]` JSON-LD + Twitter Card, gallery metadata |
| **D — Monetization** | Automated dunning cron (13 tests), team role badges, Stripe scaffold (22 tests) |
| **E — Scale** | Env-driven `I18N_PRIMARY`, SSE streaming `/api/enhance/stream`, KV backend abstraction (Upstash/Vercel/Cloudflare) |

### Theme toggle — 10-fix bug chain (this session)

| # | Bug | Fix |
|---|---|---|
| 1 | Theme doesn't persist | Inline init script |
| 2 | Toggle missing on modal | Add ThemeToggle to TemplateHeader |
| 3 | Old visitors cache | SW cache v1 → v2 |
| 4 | SW keeps caching HTML | Stop caching HTML routes |
| 5 | CSP blocks script | Add nonce attribute |
| 6 | CSP nonce unreliable | Externalize to `/theme-init.js` |
| 7 | Toggle unclickable | Modal `z-50` → `z-30` |
| 8 | Modal stays dark | Replace hardcoded `bg-slate-950/85` with theme-aware classes |
| 9 | Outer gradient dark | Inline `style={{ background: '#050308' }}` → `bg-background dark:bg-[#050308]` |
| 10 | Back button broken | `router.back()` → `router.push('/templates')` |

See `WORKLOG.md` for the full root-cause → fix chain.

### 5-layer Agent Kit scaffolded

```
.claude/
├── README.md
├── skills/         (promp-enhance, promp-test)
├── hooks/          (pre-commit-quality, post-edit-coverage, stop-summary)
├── subagents/      (code-reviewer, test-runner, explorer)
└── plugins/        (promp-tesseract/.claude-plugin/plugin.json)
```

`.claude/` is gitignored (per-developer local config). `AGENTS.md` (tracked) documents the architecture.

## Where to pick up next

### Known deferred work (from the PDF)

1. **Stripe Tax / multi-currency** — Stripe scaffolded but checkout UI + customer portal not built. Wire to monetization flow when ready.
2. **HLS streaming** — current responses are short JSON, no benefit yet. Add when streaming output is needed.
3. **Edge KV migration** — current Upstash path works. Switch to Vercel KV when monthly request volume crosses 1M.
4. **Waitlist for Pro/Team UX** — team ACL has the data layer, but the UI for inviting/transferring isn't fully polished.
5. **Cost alerts auto-tuning** — `LLM_DAILY_COST_ALERT_USD=5` is a static default. Could be made dynamic per plan tier.

### Open issues / known gaps

- **Test coverage**: 356 tests pass but core revenue paths (enhance, cron) only have integration tests via the existing routes. Unit tests for individual pricing math would help.
- **TODO cleanup**: `src/lib/email.ts:121` still has a TODO about Resend webhooks.
- **Migration docs**: `docs/database/01-erd.md` and `02-schema.md` are auto-generated. May need manual review after major schema changes.

### Useful commands

```bash
# Local dev
npm install
cp .env.example .env.local
npm run dev

# Verify
npm run typecheck
npm test
npm run lint
npm run build

# Deploy
vercel deploy --prod --yes --archive=tgz

# Cron health check
curl -s https://<your-url>/api/health

# Schema consistency
npm run test:db

# Update env vars
vercel env add <NAME> production
vercel env ls production
```

### Env vars to set in Vercel dashboard before fully going live

- `SESSION_PASSWORD` — 32+ chars (existing)
- `CRON_SECRET` — 32-byte random (required for prod)
- `KV_BACKEND` — `memory` (default) or `upstash`/`vercel`/`cloudflare`
- `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` — for shared cache
- `STRIPE_WEBHOOK_SECRET` + `STRIPE_PRICE_ID_*` — when activating Stripe
- `SENTRY_AUTH_TOKEN` — for source map upload

### Tips for continuing work

- **Auth Claude to be project-aware**: this prompt + `CLAUDE.md` + `WORKLOG.md` + `AGENTS.md` should give a fresh session enough context to keep going.
- **Theme fixes are documented in commit messages** — read the chain from `3edade4` to `9a45c0a` for the full picture.
- **Vercel CLI project binding**: `vercel deploy` is bound to the project by walking up to find `.vercel/project.json`. If you `cd` into a subdirectory that has its own `.vercel/`, you can accidentally deploy to the wrong project. Always deploy from the repo root.
- **CSP nonce plumbing**: external scripts from `'self'` are the most reliable way to ship pre-hydration code. Inline scripts with nonces are fragile across browsers.

## Contact / history

- Repository: https://github.com/manhnpd/promp-tesseract
- Project analysis: `docs/PhanTich_DuAn_PrompTesseract.pdf` (the source for the 5-phase plan)
- Roadmap completion: see `WORKLOG.md` "Phase A→E + deferred" section
- AI provider plan: Claude via Minimax (cheaper fallback), OpenAI, Gemini

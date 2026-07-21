# Payment System — Architecture & Operations Guide

> **Audience:** Devs + QA testing tomorrow
> **Scope:** All subscription + invoice + admin flows across PayOS / VietQR / Casso
> **Last updated:** 2026-07-20 (Phase 5 complete)

> **Test plan:** see [`docs/payment-test-plan.md`](./payment-test-plan.md) for the manual verification checklist you'll run tomorrow.

---

## 1. High-level architecture

```
                        ┌────────────────────────────────────────────┐
                        │           PrompTesseract                   │
                        │                                            │
   ┌──────────┐         │  /pricing  ──►  /billing/checkout         │
   │  Visitor │ ───────►│                          │                │
   └──────────┘         │                          ▼                │
                        │              ┌─────────────────────┐      │
                        │              │  CheckoutShell      │      │
                        │              │  ?provider=         │      │
                        │              └─────────────────────┘      │
                        │                  │  │  │                  │
                        │       ┌──────────┘  │  └──────────┐        │
                        │       ▼             ▼             ▼        │
                        │   PayOSCheckout VietQRCheckout Casso...   │
                        │       │             │             │        │
                        │       ▼             ▼             ▼        │
                        │   ┌────────┐   ┌──────────┐   ┌──────────┐  │
                        │   │ PayOS  │   │  VietQR  │   │  Casso   │  │
                        │   └───┬────┘   └────┬─────┘   └────┬─────┘  │
                        │       └────────────┼──────────────┘        │
                        │                    ▼                       │
                        │   ┌────────────────────────────────────┐   │
                        │   │   Subscription + Invoice + Audit  │   │
                        │   │   ┌────────────────────────────┐  │   │
                        │   │   │  /admin/billing dashboard  │  │   │
                        │   │   │   (MRR / dunning / funnel) │  │   │
                        │   │   └────────────────────────────┘  │   │
                        │   └────────────────────────────────────┘   │
                        └────────────────────────────────────────────┘
                              ▲          ▲          ▲
                              │ webhook  │ admin    │ webhook
                              │          │ confirm  │
                         ┌────┴────┐ ┌───┴────┐ ┌───┴────┐
                         │  PayOS  │ │ VietQR │ │ Casso  │
                         │ (VND)   │ │ (VND)  │ │ (VND)  │
                         └─────────┘ └────────┘ └────────┘
```

---

## 2. Gateways matrix

| Gateway | Path | Currency | Auto-confirm | Admin override | Refund |
|---|---|---|---|---|---|
| **PayOS** | `/api/billing/payos-checkout` → `/api/payment/payos/webhook` | VND | ✅ webhook | ❌ n/a | ✅ `/api/billing/payos-refund` (admin) |
| **VietQR (manual)** | `/api/billing/vietqr-checkout` → `/admin/vietqr` (admin click) | VND | ❌ admin only | ✅ `/api/admin/billing/confirm-vietqr` | ✅ `/api/billing/refund-vnd` (admin, manual bank transfer) |
| **Casso (auto)** | Same VietQR flow → `/api/payment/casso/webhook` | VND | ✅ webhook (Casso polls bank) | ✅ `/api/admin/billing/confirm-vietqr` (fallback) | ✅ `/api/billing/refund-vnd` |

**PayOS flow:**
1. User clicks "Upgrade" → `CheckoutShell` routes to `PayOSCheckout` client
2. Client POSTs `/api/billing/payos-checkout` → returns `checkoutUrl` + QR
3. User scans QR or pays via bank app
4. PayOS POSTs `/api/payment/payos/webhook` → `setUserPlan(user, 'pro')` + invoice row insert

**VietQR + Casso (dual mode):**
1. User clicks "Upgrade" → `VietQRCheckout` calls `/api/billing/vietqr-checkout`
2. VietQR.io generates QR image; row inserted as `status='pending'`
3. User scans + transfers to bank
4. **Casso path** (if configured): bank sends webhook to Casso → Casso POSTs to `/api/payment/casso/webhook` → row flips to `succeeded` + user upgraded (auto)
5. **Manual fallback**: Admin sees the row in `/admin/vietqr`, clicks "Xác nhận" → `/api/admin/billing/confirm-vietqr` → row flips to `confirmed` + user upgraded

---

## 3. Key files reference

| Concern | Path |
|---|---|
| Plan registry (single source of truth) | `src/lib/subscriptions.ts` — `PLAN_PRICES_VND`, `PLAN_PRICES_USD`, `PLAN_LABELS`, `getPlanInfo()` |
| PayOS webhook + library | `src/app/api/payment/payos/webhook/route.ts`, `src/lib/payment/payos.ts` |
| Casso webhook + library | `src/app/api/payment/casso/webhook/route.ts`, `src/lib/payment/casso.ts` |
| Invoice generator (PDF + numbering) | `src/lib/invoice.ts`, `src/lib/pdf.ts` |
| Admin billing dashboard | `src/app/admin/billing/page.tsx` + `src/components/admin/billing/*` |
| Metrics + cache invalidation | `src/lib/admin-billing-metrics.ts` |
| Server-side observability | `src/lib/observability.server.ts`, `src/lib/payment/observability-events.ts` |
| Test utilities (signature helpers, mocks) | `src/test-utils/webhook.ts` |
| Webhook integration tests | `src/app/api/payment/*/webhook/route.test.ts` |

---

## 4. Subscription lifecycle

```
                  ┌───────────────────────────────────────────┐
                  │  Plan transitions (subscriptions table)   │
                  └───────────────────────────────────────────┘

  free ────────────► pro (PayOS checkout) ────────────────► pro
  free ────────────► pro (VietQR + Casso) ────────────────► pro
  free ────────────► team (PayOS / VietQR) ──────────────► team

  pro ──────────────► free (admin confirmation)
  team ─────────────► free (admin confirmation)
  pro ──────────────► team (admin upgrade)
  team ─────────────► pro (admin downgrade via /api/billing/upgrade)
```

**Quota reset (monthly UTC):**
- `tokens_reset_at` defaults to first of next month UTC at user creation
- `getTokenUsage()` lazy-resets on read: if `now() > tokens_reset_at` → reset to 0 + advance window
- `setUserPlan(user, 'free')` resets quota and tokens_used immediately

---

## 5. Invoice lifecycle

```
  ┌─────────────────────────────────────────────────────────────────┐
  │  invoices.status transitions                                    │
  └─────────────────────────────────────────────────────────────────┘

  draft ──► issued ──► paid ──► refunded
                       │
                       └────► void (admin manual)

  When a paid invoice is recorded:
    - PayOS: webhook inserts on success (amount = data.amount)
    - VietQR: admin confirm + Casso webhook both insert
    - /api/cron/issue-monthly-invoices: re-issues every 1st of month

  Refund flow:
    1. Admin clicks "Hoàn tiền" on /admin/billing/invoices
    2. POST `/api/billing/payos-refund` or `/api/billing/refund-vnd`
    3. Gateway refunds → captureServer('payment_refunded') + logAudit
    4. UPDATE invoices SET status='refunded', refunded_at=now
```

**Invoice number format**: `PT-YYYYMM-NNNN` where NNNN is a 4-digit monotonic counter per UTC month. Generated atomically inside `withTransaction` to prevent collisions under concurrent inserts.

---

## 6. Cron jobs

| Cron | Schedule | Auth | Purpose |
|---|---|---|---|
| `quota-warning` | `0 9 25 * *` (Vercel) | Bearer `CRON_SECRET` | Email users at ≥85% quota |
| `weekly-digest` | `0 2 * * 0` (Vercel) | Bearer `CRON_SECRET` | Weekly activity digest |
| `cleanup-payment-tables` | (manual) | Bearer `CRON_SECRET` | Expire pending VietQR + GC processed_events >90d + daily_call_counter >7d |
| `issue-monthly-invoices` | `0 9 1 * *` (Vercel) | Bearer `CRON_SECRET` | Recurring invoice issuance (skip if dry-run) |

To trigger a cron manually (dev): `curl -H "Authorization: Bearer $CRON_SECRET" -X POST http://localhost:3000/api/cron/<name>`

---

## 7. Webhook reliability

Payment webhooks share the same reliability primitives:

| Concern | Implementation |
|---|---|
| Signature verification | Constant-time HMAC compare (`crypto.timingSafeEqual`) |
| Replay protection | 5-min window on `transactionDateTime` / `transaction_time` |
| Idempotency | `processed_events` table with gateway-prefixed event_id (`payos:<sha256>`, ...) |
| 500 vs 200 | Infra errors return 500 (gateway retries); domain errors return 200 (no retry) |
| Metrics cache invalidation | Every successful state change calls `invalidateAdminMetricsCache()` so `/admin/billing` reflects within seconds |
| Observability | `captureServer('payment_completed' | 'payment_failed')` on every transition |

**Adding a new webhook provider:**
1. Mirror the relevant `src/lib/payment/*.ts` signature helpers for the provider
2. Add the provider to the gateway union on `isWebhookEventProcessed` / `recordWebhookEvent`
3. Add a dedup key strategy in the new webhook route
4. Call `captureServer` + `invalidateAdminMetricsCache` after successful state change
5. Write an integration test in `route.test.ts` co-located with the route

---

## 8. Observability surface

**Server-side events emitted via `captureServer`:**

| Event | Properties |
|---|---|
| `payment_completed` | `{ gateway, plan, amount_minor, currency, user_id, order_code }` |
| `payment_failed` | `{ gateway, plan, reason, user_id, order_code }` |
| `payment_refunded` | `{ gateway, amount_minor, currency, user_id, refund_id }` |
| `pricing_visit` | `{ source: 'pricing_page' }` (client-side capture via PostHog) |

**Dashboard source-of-truth split:**
- `subscriptions` + `invoices` tables → admin dashboard (SQL aggregations)
- PostHog → funnel/conversion analytics (pricing_visit, page views)

---

## 9. Admin dashboard

`/admin/billing` shows:

| Widget | Source | Cache TTL |
|---|---|---|
| MRR (current + 6-month trend) | `invoices` + `vat` | 60s |
| ARPU | `subscriptions` + `invoices` | 60s |
| Conversion funnel | `audit_log` + `subscriptions` | 60s |
| Provider mix | `invoices.payos_order_code` + gateway metadata | 60s |
| Dunning queue | `subscriptions.payment_failed_count > 0` | 60s |
| Invoice table | `invoices ⋈ users` (filterable, paginated) | direct |

Invalidated by every webhook handler on successful state change.

---

## 10. Common pitfalls when testing tomorrow

1. **Payment env vars in `.env.local`** — `PAYOS_CLIENT_ID`/`API_KEY`/`CHECKSUM_KEY`, `ENABLE_VIETQR=true` + `VIETQR_*` fields, and optional `CASSO_API_KEY`.
2. **Webhook signature** — PayOS / Casso dashboards send signed POSTs; verify the signature before processing.
3. **Quota counters reset on plan change** — plan changes reset the token quota and counters according to the selected plan.
4. **VietQR manual confirm** — without Casso configured, the row sits in `/admin/vietqr` until an admin clicks "Xác nhận". Set `CASSO_API_KEY` to enable auto-confirm.
5. **Invoice numbering** — unique per UTC month. Running `issue-monthly-invoices` twice in the same month skips rows already issued.
6. **PDF invoice render** — uses pdf-lib + subsetted Noto Sans. Test in production-equivalent locale (Vietnamese) to verify diacritics render.
7. **Admin dashboard cache** — `invalidateAdminMetricsCache()` fires on every payment event. Manually clear by restarting the server.

---

## 11. Failure modes & recovery

| Symptom | Likely cause | Recovery |
|---|---|---|
| User paid but plan stayed `free` | Webhook not delivered / signature failed | Replay the PayOS or Casso webhook; check Vercel logs for signature verification failures |
| User paid but plan stayed `free` (VietQR) | Admin never clicked confirm OR Casso not configured | Open `/admin/vietqr`, click "Xác nhận" |
| PayOS webhook 401 | `PAYOS_CHECKSUM_KEY` mismatch between PayOS dashboard and `.env` | Re-copy from PayOS dashboard |
| Invoice PDF blank Vietnamese | Old Noto Sans not bundled | Re-run `npm install` (forces font file fetch) |
| Admin dashboard stale | Cache invalidation bug | Restart server (60s memo cleared) |
| `vietqr_payments` rows pile up | Cron never ran | `curl POST /api/cron/cleanup-payment-tables` |

---

> **Owner:** Tech lead · **Reviewers:** Backend devs · **Cadence:** Update when payment flows change

# Payment System — Manual Test Plan

> **Date:** 2026-07-21 (tomorrow)
> **Scope:** End-to-end smoke test of PayOS, VietQR, Casso, invoice, and admin payment paths
> **Companion:** [`docs/payment-system.md`](./payment-system.md) — architecture reference
> **Note:** Stripe was removed. This checklist covers the supported Vietnamese payment gateways only.

---

## Pre-flight (5 min)

- [ ] `npm install` (in case pdf-lib / @pdf-lib/fontkit got pulled in)
- [ ] `npm run typecheck && npm run lint && npm test` — all green
- [ ] `.env.local` has at minimum:
  - `PAYOS_CLIENT_ID=...`, `PAYOS_API_KEY=...`, `PAYOS_CHECKSUM_KEY=...`
  - `ENABLE_VIETQR=true` + `VIETQR_BANK_CODE`, `VIETQR_ACCOUNT_NO`, `VIETQR_ACCOUNT_NAME`
  - `CASSO_API_KEY=...` (optional, but enables auto-confirm)
  - `CRON_SECRET=test123`
- [ ] `npm run dev` (port 3000)

---

## 1. Free → Pro (PayOS sandbox)

- [ ] `/pricing?provider=payos` (force PayOS path)
- [ ] Click Upgrade → `PayOSCheckout` calls `/api/billing/payos-checkout`
- [ ] Redirects to PayOS sandbox URL → scan QR with PayOS test app
- [ ] PayOS sends webhook → `setUserPlan(user, 'pro')`
  - [ ] DB: `vietqr_payments.status='succeeded'`, invoice row inserted with `payos_order_code`
- [ ] Replay webhook via PayOS dashboard "Resend" button
  - [ ] Response: `{ received: true, dedup: true }`
  - [ ] No duplicate `setUserPlan` call
- [ ] Try with `transactionDateTime` 10 minutes in the past → "stale event" log

**Expected duration**: 3 min

---

## 2. VietQR (manual admin confirm) — without Casso

- [ ] `.env.local`: temporarily unset `CASSO_API_KEY` to disable auto-confirm
- [ ] `/pricing` → Upgrade with VietQR (Pro)
- [ ] `VietQRCheckout` POSTs `/api/billing/vietqr-checkout`
  - [ ] Returns `qrImageUrl` from vietqr.io
  - [ ] Row inserted in `vietqr_payments` with `status='pending'`
- [ ] QR rendered with countdown
- [ ] Log in as admin → `/admin/vietqr`
  - [ ] Pending row visible with `add_info`, `amount_vnd`, `expires_at`
- [ ] Click "Xác nhận"
  - [ ] DB: `vietqr_payments.status='confirmed'`, `confirmed_by=admin.id`
  - [ ] `subscriptions.plan='pro'`, `tokens_quota=1_000_000`
  - [ ] Invoice row inserted
  - [ ] Audit log entry: `vietqr_confirm_admin`
  - [ ] `/billing` invoice history now has 1 entry

**Expected duration**: 2 min

---

## 3. VietQR (Casso auto-confirm)

- [ ] Re-enable `CASSO_API_KEY`
- [ ] Create a new VietQR session
- [ ] Casso dashboard → send mock webhook to `/api/payment/casso/webhook` with a signed payload pointing at the new session
  - [ ] Signature uses `CASSO_WEBHOOK_SECRET` (or API key fallback)
  - [ ] `when` is recent (within 5 min)
- [ ] Verify:
  - [ ] `vietqr_payments.status='succeeded'`, `casso_reference=<tid>`
  - [ ] `subscriptions.plan='pro'`
  - [ ] Audit log: `casso_auto_confirm`
  - [ ] Invoice row inserted
- [ ] Replay same webhook → `{ received: true, dedup: true }`
- [ ] Send with stale `when` (>5 min) → 200 with "stale event" log

**Expected duration**: 3 min

---

## 4. Admin dashboard

- [ ] `/admin/billing` (admin only)
  - [ ] MRR card shows non-zero (after at least 1 paid invoice from any gateway)
  - [ ] ARPU card shows value
  - [ ] Conversion funnel renders with `pricing_visit` stage marked as TODO/unmeasured
  - [ ] Provider mix dashboard shows PayOS + VietQR/Casso totals
  - [ ] Dunning queue table: empty if all good, otherwise lists users with `payment_failed_count > 0`

**Expected duration**: 2 min

---

## 5. Cron jobs

- [ ] `curl -X POST -H "Authorization: Bearer test123" http://localhost:3000/api/cron/cleanup-payment-tables`
  - [ ] Response: `{ ok: true, expiredVietqr: N, prunedEvents: M, prunedDaily: K }`
- [ ] `curl -X POST -H "Authorization: Bearer test123" http://localhost:3000/api/cron/issue-monthly-invoices`
  - [ ] Response: `{ ok: true, issued: N, errors: [...] }`

**Expected duration**: 2 min

---

## 6. Unified checkout redirect

- [ ] Visit old URL: `/billing/vietqr-pay?session_id=vqr_abc&plan=team`
  - [ ] Should redirect to `/billing/checkout?provider=vietqr&session_id=vqr_abc&plan=team`
  - [ ] All search params preserved
- [ ] Visit old URL: `/billing/payos-checkout?status=succeeded&orderCode=12345`
  - [ ] Redirects to `/billing/checkout?provider=payos&status=succeeded&orderCode=12345`
  - [ ] PayOSCheckout shows success state
- [ ] Visit: `/billing/checkout?provider=unknown`
  - [ ] Redirects to `/pricing`

**Expected duration**: 1 min

---

## 7. Pricing toggle

- [ ] `/pricing?currency=vnd` → shows VND prices (~225.000 ₫ / tháng)
- [ ] `/pricing?currency=usd` → shows USD ($9 / tháng)
- [ ] `/pricing?cycle=yearly` → shows yearly prices with "Tiết kiệm 20%" badge
- [ ] Currency toggle persists in `localStorage['pt_currency']`
- [ ] Billing cycle toggle persists in `localStorage['pt_billing_cycle']`

**Expected duration**: 1 min

---

## 8. Vietnamese PDF

- [ ] Download any invoice PDF
- [ ] Open in PDF viewer
- [ ] Verify "Cảm ơn quý khách" renders with diacritics (no "Cam on quy khach" fallback)
- [ ] Verify amounts in VND format ("225.000 ₫")

**Expected duration**: 1 min

---

## Acceptance criteria

ALL of the following must pass:

- [ ] TypeScript / lint / tests: `npm run typecheck && npm run lint && npm test && npm run test:db` — 0 errors, remaining payment tests pass
- [ ] All 8 sections above: green
- [ ] No console.error / unhandled rejection in Vercel logs
- [ ] Admin dashboard renders with real data within 1 second of payment event
- [ ] PDF invoice has Vietnamese diacritics

---

## Reporting bugs

If anything fails, capture:
1. Request ID (Vercel logs)
2. Webhook payload (PayOS dashboard / Casso dashboard)
3. DB state at failure: `sqlite3 data/app.db "SELECT * FROM <table> WHERE <condition>"`
4. Browser console output (DevTools → Console)
5. Server logs around the time of the failure

Send to tech lead with the section # from this doc.

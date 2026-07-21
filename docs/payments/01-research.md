# Payment Methods Research — Vietnam + International

**Ngày:** 2026-07-10
**Mục đích:** Đánh giá các cổng thanh toán phù hợp cho PrompTesseract, đề xuất lộ trình tích hợp theo từng phase.

---

## TL;DR — Đề xuất

| Phase | Scope | Effort | Lý do ưu tiên |
|---|---|---|---|
| **Phase 1** | **PayOS + VietQR/Casso** cho subscription payments | 2-3 ngày | Phù hợp khách hàng Việt Nam, QR và webhook tự động xác nhận. |
| **Phase 2** | **VNPay** — local bank transfer + ATM cards | 1 tuần | Chiếm ~30% thị trường VN, khách hàng chính của app. Bắt buộc để giảm drop-off. |
| **Phase 3** | **Momo** e-wallet | 3-5 ngày | 25% thị trường, người dùng trẻ. Bổ trợ cho VNPay. |
| **Phase 4** | **SePay** — modern QR banking aggregator | 2-3 ngày | REST API đơn giản, fee thấp nhất (1.2% + 1k VND), webhook realtime, tốt cho SMB. |
| **Phase 5** | ZaloPay + PayPal (optional) | 1 tuần | ZaloPay cho Zalo ecosystem, PayPal cho international users. |

**Đề xuất MVP cut (1 tuần)**: Phase 1 (PayOS + VietQR/Casso) → cover subscription payments cho thị trường VN.

---

## 1. Market context (Vietnam)

- **Digital payments VN:** ~$24B (2024), top 4 Đông Nam Á
- **B2B payments VN:** $5.2B (2024), CAGR 9.2% (2026-2032)
- **SEA payment gateway market:** $2.5B (2025) → $4.98B (2032)
- **Local gateways dominate** consumer e-commerce: MoMo + ZaloPay + VNPay ≈ 70% combined

---

| Gateway | Fee | Thị trường VN | Tích hợp | Tốt cho | Đã có trong repo |
|---|---|---|---|---|---|
| **VNPay** | 1.6% domestic | ~30% (largest local) | Medium — HMAC-SHA512 signed params, redirect flow | Bank apps (Vietcombank, Techcombank, BIDV…), ATM cards, installments | ❌ |
| **MoMo** | 1.5% | ~25% | Medium — REST API, OAuth2 | E-wallet, younger demo (18-35) | ❌ |
| **ZaloPay** | 1.4% | ~15% | Medium | Zalo ecosystem users | ❌ |
| **SePay** | 1.2% + 1k VND | Growing SMB | Low — REST API, 24-48h onboarding | Modern SMBs, banking QR aggregator | ❌ |
| **VietQR** | ~0 (just QR) | All banks | Low — already built | Bank transfer fallback | ⚠️ Basic (no auto-reconcile) |
| **PayPal** | 3.5% + $0.30 | Intl | Low — SDK exists | International users (US/EU) | ❌ |

Sources: [momo.vn pricing](https://momo.vn/business/fees), [zalopay.vn pricing](https://zalopay.vn/business/pricing), [vnpay.vn pricing](https://vnpay.vn/merchant/pricing), [sepay.vn product](https://sepay.vn/product)

---

## 3. Current state in PrompTesseract

### Subscription payments (Pro/Team plans)
- ✅ `/api/billing/payos-checkout/route.ts` — creates PayOS checkout session
- ✅ `/api/billing/vietqr-checkout/route.ts` — generates VietQR data URL
- ✅ `UpgradeModal.tsx` + `UpgradeButton.tsx` — UI flow
- ✅ Subscription webhooks for PayOS and Casso events
- ⚠️ **Follow-up:** invoice dunning and receipt UX improvements

### Marketplace payments (one-time purchase)
- ✅ Local marketplace gateway routes handle VND purchase flows
- ✅ Marketplace webhooks verify signatures and update sale status
- ⚠️ **Missing:** Refund API, dispute handling, seller payout webhook (`payout.paid`)

---

## 4. Per-gateway integration details

### Phase 2: VNPay (Local bank transfer + ATM)

**Effort:** 5-7 days

**Vietnam market share:** ~30% (largest local gateway). Supports:
- 38+ Vietnamese banks via QR / app-to-app
- Domestic ATM cards (Napas)
- Installments (0%, 6/12 months)
- International cards via partner schemes

**Integration pattern:** Hosted redirect (no iframe)

**API flow:**
```
1. Buyer clicks "Thanh toán VNPay" 
   → POST /api/payment/vnpay/create with {listingId}
   → Backend creates payment URL with HMAC-SHA512 signed params
   → Returns {paymentUrl: 'https://sandbox.vnpayment.vn/...'}
   
2. window.location.href = paymentUrl (or redirect)
   → User completes payment on VNPay (bank app, ATM card, etc.)
   
3. VNPay redirects back to /marketplace/[id]?vnpay=success
   → Frontend shows confirmation, refresh sale status
   
4. Async: VNPay calls IPN webhook /api/payment/vnpay/ipn
   → Verify HMAC signature
   → Update sale row to 'succeeded'
   → Trigger license grant
```

**Files to add:**
- `src/lib/payment/vnpay.ts` — HMAC-SHA512 signing, URL builder
- `src/app/api/payment/vnpay/create/route.ts` — create payment
- `src/app/api/payment/vnpay/ipn/route.ts` — webhook (server-to-server)
- `src/app/api/payment/vnpay/return/route.ts` — return URL handler
- `src/components/payment/VNPayButton.tsx` — checkout button + redirect

**Env vars needed:**
- `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL` (sandbox or prod)

**Critical:** Idempotency — VNPay may retry IPN; verify against our DB to avoid double-credit.

---

### Phase 3: MoMo (E-wallet)

**Effort:** 3-5 days

**Vietnam market share:** ~25%, dominant in 18-35 demographic

**Integration pattern:** App-to-app (deep link) or web redirect

**API flow:** Similar to VNPay — backend creates payment request, redirect to MoMo gateway, webhook updates status.

**Key consideration:** MoMo requires merchant account approval (1-2 weeks). For dev, use `momo.vn/business` sandbox.

**Files to add:**
- `src/lib/payment/momo.ts` — request signing (RSA or HMAC), URL builder
- `src/app/api/payment/momo/create/route.ts`
- `src/app/api/payment/momo/ipn/route.ts`
- `src/components/payment/MoMoButton.tsx`

---

### Phase 4: SePay (Modern banking QR aggregator)

**Effort:** 2-3 days

**Why interesting:**
- 1.2% + 1k VND fee (lowest)
- 24-48h onboarding (vs 1-2 weeks for VNPay/MoMo)
- REST API (modern, no HMAC ceremony)
- Webhook realtime: bank → SePay → your webhook
- 40+ Vietnamese banks supported

**Use case:** Modern SMBs, fast onboarding, transparent fees. Good as a "lite" alternative to VNPay if VNPay integration gets stuck.

**Files to add:**
- `src/lib/payment/sepay.ts` — REST client
- `src/app/api/payment/sepay/create/route.ts`
- `src/app/api/payment/sepay/webhook/route.ts`

---

## 5. Implementation roadmap

```
W1  Phase 2 prep: VNPay sandbox account        [█░░░░░░░░░] 1 day
W2  Phase 2: VNPay integration                [████████░░] 5 days
W3  Phase 3: Momo integration                [██████░░░░] 4 days
W4  Phase 4: SePay + polish                  [████░░░░░░] 3 days
W6  Testing, E2E, deploy to prod             [█████░░░░░] 5 days
```

**Total: ~6 weeks** for full multi-gateway coverage.

---

## 6. CSP + security considerations

Payment gateways use server-side redirect and webhook flows; no payment SDK origins are added to CSP.

VNPay / MoMo are server-redirect flows — no CSP changes needed (browser navigates away).

VNPay IPN webhook MUST:
- Verify HMAC-SHA512 signature with shared secret
- Reject requests with mismatched signature
- Use constant-time comparison
- Idempotency via transaction ref (vnp_TxnRef)

---

## 7. Open questions for stakeholder

1. **Target market priority** — VN-first hay quốc tế?
   - VN-first: Phase 2 (VNPay) là P0
2. **Merchant account onboarding** — ai sẽ apply cho VNPay/MoMo? (cần giấy tờ doanh nghiệp VN)
3. **MDR / fee absorption** — pass phí cho user, hay absorb vào giá?
4. **Refund policy** — 30-day hay 14-day? (marketplace)
5. **Crypto payment** — cần support USDC/ETH? (out of scope MVP)

---

## 8. References

- [Vietnam Payment Gateway Comprehensive Guide 2025 (naustud.io)](https://naustud.io/blog/vietnam-payment-gateway-guide)
- [MoMo e-Wallet merchant rates (momo.vn)](https://momo.vn/business/fees)
- [ZaloPay merchant fee structure (zalopay.vn)](https://zalopay.vn/business/pricing)
- [VNPay 2025 merchant pricing (vnpay.vn)](https://vnpay.vn/merchant/pricing)
- [SePay product page (sepay.vn)](https://sepay.vn/product)
- [Payment Gateway Integration Checklist for Vietnam (naustud.io)](https://naustud.io/checklist/vietnam-payment-integration)
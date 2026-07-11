#!/usr/bin/env bash
# scripts/setup-payment-env.sh
#
# Configures all payment-provider env vars on Vercel production.
# Run once after `vercel login` to enable Stripe, VNPay, MoMo, SePay.
#
# Required for each provider:
#   Stripe     - STRIPE_SECRET_KEY (always required)
#              - STRIPE_WEBHOOK_SECRET (for subscription events)
#              - STRIPE_PRICE_PRO, STRIPE_PRICE_TEAM (price IDs)
#              - STRIPE_WEBHOOK_SECRET_MARKETPLACE (for marketplace events)
#   VNPay      - VNPAY_TMN_CODE, VNPAY_HASH_SECRET
#   MoMo       - MOMO_PARTNER_CODE, MOMO_ACCESS_KEY, MOMO_SECRET_KEY
#   SePay      - SEPAY_API_KEY
#
# Most vars default to a safe value (sandbox URL, empty string) so
# the rest of the app can boot even when one provider is unconfigured.
# The /billing page reports provider availability based on whether the
# required secret is set.

set -euo pipefail

if ! command -v vercel >/dev/null 2>&1; then
  echo "❌ vercel CLI not found. Install: npm i -g vercel"
  exit 1
fi

if ! vercel whoami >/dev/null 2>&1; then
  echo "❌ not logged in. Run: vercel login"
  exit 1
fi

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

# Safely add an env var only if it isn't already set on the server.
add_if_missing() {
  local key="$1"
  local value="$2"
  if vercel env ls production 2>/dev/null | grep -qE "^[[:space:]]*${key}[[:space:]]"; then
    echo "  ⏭  ${key} (already set)"
    return 0
  fi
  echo "$value" | vercel env add "$key" production --value @- --yes >/dev/null 2>&1
  echo "  ✅ ${key}"
}

# --- Stripe (always needed) ---
echo ""
echo "🔑  STRIPE (subscriptions + Connect)"
read -r -s -p "  STRIPE_SECRET_KEY (sk_live_... or sk_test_...): " SK
echo ""
if [[ -n "$SK" ]]; then
  echo "$SK" | vercel env add STRIPE_SECRET_KEY production --value @- --yes >/dev/null 2>&1
  echo "  ✅ STRIPE_SECRET_KEY"
fi

read -r -p "  STRIPE_WEBHOOK_SECRET (whsec_..., or Enter to skip): " WS
echo ""
if [[ -n "$WS" ]]; then
  echo "$WS" | vercel env add STRIPE_WEBHOOK_SECRET production --value @- --yes >/dev/null 2>&1
  echo "  ✅ STRIPE_WEBHOOK_SECRET"
fi

read -r -p "  STRIPE_PRICE_PRO (price_..., or Enter to skip): " PP
echo ""
if [[ -n "$PP" ]]; then
  echo "$PP" | vercel env add STRIPE_PRICE_PRO production --value @- --yes >/dev/null 2>&1
  echo "  ✅ STRIPE_PRICE_PRO"
fi

read -r -p "  STRIPE_PRICE_TEAM (price_..., or Enter to skip): " PT
echo ""
if [[ -n "$PT" ]]; then
  echo "$PT" | vercel env add STRIPE_PRICE_TEAM production --value @- --yes >/dev/null 2>&1
  echo "  ✅ STRIPE_PRICE_TEAM"
fi

read -r -p "  STRIPE_WEBHOOK_SECRET_MARKETPLACE (whsec_..., or Enter to skip): " WSM
echo ""
if [[ -n "$WSM" ]]; then
  echo "$WSM" | vercel env add STRIPE_WEBHOOK_SECRET_MARKETPLACE production --value @- --yes >/dev/null 2>&1
  echo "  ✅ STRIPE_WEBHOOK_SECRET_MARKETPLACE"
fi

# --- VNPay ---
echo ""
echo "🏦  VNPay (Vietnam bank transfer)"
add_if_missing "VNPAY_URL" "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"
read -r -p "  VNPAY_TMN_CODE (or Enter to skip): " VTMN
echo ""
if [[ -n "$VTMN" ]]; then
  echo "$VTMN" | vercel env add VNPAY_TMN_CODE production --value @- --yes >/dev/null 2>&1
  echo "  ✅ VNPAY_TMN_CODE"
fi
read -r -s -p "  VNPAY_HASH_SECRET (or Enter to skip): " VHS
echo ""
if [[ -n "$VHS" ]]; then
  echo "$VHS" | vercel env add VNPAY_HASH_SECRET production --value @- --yes >/dev/null 2>&1
  echo "  ✅ VNPAY_HASH_SECRET"
fi

# --- MoMo ---
echo ""
echo "📱  MoMo (Vietnamese e-wallet)"
add_if_missing "MOMO_ENDPOINT" "https://test-payment.momo.vn"
read -r -p "  MOMO_PARTNER_CODE (or Enter to skip): " MPC
echo ""
if [[ -n "$MPC" ]]; then
  echo "$MPC" | vercel env add MOMO_PARTNER_CODE production --value @- --yes >/dev/null 2>&1
  echo "  ✅ MOMO_PARTNER_CODE"
fi
read -r -p "  MOMO_ACCESS_KEY (or Enter to skip): " MAK
echo ""
if [[ -n "$MAK" ]]; then
  echo "$MAK" | vercel env add MOMO_ACCESS_KEY production --value @- --yes >/dev/null 2>&1
  echo "  ✅ MOMO_ACCESS_KEY"
fi
read -r -s -p "  MOMO_SECRET_KEY (or Enter to skip): " MSK
echo ""
if [[ -n "$MSK" ]]; then
  echo "$MSK" | vercel env add MOMO_SECRET_KEY production --value @- --yes >/dev/null 2>&1
  echo "  ✅ MOMO_SECRET_KEY"
fi

# --- SePay ---
echo ""
echo "💳  SePay (banking API aggregator)"
add_if_missing "SEPAY_API_BASE" "https://api.sepay.vn"
add_if_missing "SEPAY_ENV" "sandbox"
read -r -s -p "  SEPAY_API_KEY (or Enter to skip): " SAK
echo ""
if [[ -n "$SAK" ]]; then
  echo "$SAK" | vercel env add SEPAY_API_KEY production --value @- --yes >/dev/null 2>&1
  echo "  ✅ SEPAY_API_KEY"
fi

# --- Done ---
echo ""
echo "📋  Current payment env on Vercel:"
vercel env ls production 2>/dev/null | grep -E "STRIPE|VNPAY|MOMO|SEPAY" || echo "  (none)"

echo ""
echo "🔄  Triggering redeploy so new env vars take effect..."
LATEST=$(vercel ls --prod | grep -oE "prompt-optimizer-[a-z0-9]+-manhnpds-projects" | head -1)
echo "   Promoting: $LATEST"
vercel alias set prompt-optimizer-phi-sandy.vercel.app "$LATEST" 2>&1 | tail -1
echo ""
echo "🎉  Done! Open /billing to see provider availability."

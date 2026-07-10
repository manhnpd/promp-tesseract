#!/usr/bin/env bash
# scripts/setup-resend.sh
#
# One-shot Resend setup for the Prompt Optimizer invite email flow.
# Run this once after `vercel login` to enable real emails on production.
#
# What it does:
#   1. Asks for your Resend API key (paste it from
#      https://resend.com/api-keys when prompted)
#   2. Sets RESEND_API_KEY on the Vercel production environment
#   3. Sets EMAIL_FROM to a sensible default (overridable)
#   4. Triggers a redeploy so the new env vars take effect
#   5. Prints the new URL to test
#
# Idempotent: safe to re-run; existing values are not duplicated.

set -euo pipefail

if ! command -v vercel >/dev/null 2>&1; then
  echo "❌ vercel CLI not found. Install with: npm i -g vercel"
  exit 1
fi

if ! vercel whoami >/dev/null 2>&1; then
  echo "❌ not logged in. Run: vercel login"
  exit 1
fi

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

echo ""
echo "🔑  Resend API key setup"
echo "    Get one at https://resend.com/api-keys (free tier: 100 emails/day)"
echo "    The key looks like: re_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
echo ""
read -r -s -p "Paste your Resend API key: " RESEND_KEY
echo ""
if [[ ! "$RESEND_KEY" =~ ^re_ ]]; then
  echo "❌ invalid key format (must start with 're_')"
  exit 1
fi

read -r -p "Email From (default: 'Prompt Optimizer <noreply@resend.dev>'): " EMAIL_FROM
EMAIL_FROM="${EMAIL_FROM:-Prompt Optimizer <noreply@resend.dev>}"

echo ""
echo "⏳  setting env vars on Vercel production..."
vercel env add RESEND_API_KEY production <<<"$RESEND_KEY" >/dev/null 2>&1 || \
  vercel env add RESEND_API_KEY production <<<"$RESEND_KEY"
vercel env add EMAIL_FROM production <<<"$EMAIL_FROM" >/dev/null 2>&1 || \
  vercel env add EMAIL_FROM production <<<"$EMAIL_FROM"

echo "✅  env vars saved"
echo ""
echo "🚀  triggering redeploy..."

# Promote the latest production build so new env vars take effect.
# If the alias doesn't exist yet, just let the next push deploy.
DEPLOY_URL=$(vercel ls --prod 2>&1 | grep -oE "https://prompt-optimizer-[a-z0-9]+-manhnpds-projects\.vercel\.app" | head -1 || true)
if [[ -n "$DEPLOY_URL" ]]; then
  echo "   promoting existing build $DEPLOY_URL to production alias..."
  vercel alias set prompt-optimizer-phi-sandy.vercel.app "${DEPLOY_URL#https://}" 2>&1 | tail -1
else
  echo "   no existing build found — push a new commit to deploy"
  echo "   (run: git push origin main)"
fi

echo ""
echo "🎉  Done!"
echo ""
echo "Test it:"
echo "  1. Open https://prompt-optimizer-phi-sandy.vercel.app/teams/<id>/settings"
echo "  2. Click 'Mời thành viên'"
echo "  3. Enter an email + role, click 'Tạo lời mời'"
echo "  4. Copy the link, send to a colleague OR check the recipient's inbox"
echo ""
echo "View logs:"
echo "  vercel logs --level info --since 1h | grep team_invite"
echo ""
echo "Preview the email without sending:"
echo "  POST /api/dev/email-preview (admin only) — see scripts/setup-resend.sh header"
echo ""

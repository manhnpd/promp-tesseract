/**
 * Cron: issue monthly invoices
 *
 * POST /api/cron/issue-monthly-invoices
 *   Protected by CRON_SECRET (Authorization: Bearer <secret>). In dev
 *   (no CRON_SECRET configured) the call is allowed through so a
 *   developer can trigger it manually with
 *   `curl -X POST http://localhost:3000/api/cron/issue-monthly-invoices`.
 *
 * Walks every active paid subscription (pro / team, status='active') and
 * issues a recurring VAT invoice for the current month. The invoice
 * number is pulled from `generateInvoiceNumber()` (atomic per-period
 * counter inside `src/lib/invoice.ts`); the email body comes from
 * `formatVatInvoice()` and the PDF download link is appended so the
 * customer can grab the per-invoice PDF.
 *
 * Gateway inheritance: rather than asking the user again, we mirror the
 * last gateway they paid through. The latest invoice row for each user
 * exposes `stripe_invoice_id` (Stripe) or `payos_order_code` (PayOS).
 * VietQR is the implicit fallback — first-time subscribes usually come
 * through admin-confirmed bank transfer and won't have a row yet, so we
 * default to VietQR.
 *
 * This is a recurring statement, NOT a fresh payment, so we deliberately
 * skip the `captureServer('payment_completed')` emission — that event is
 * already fired at the moment the gateway confirms the charge. Recurring
 * invoices are bookkeeping.
 *
 * Schedule: 0 9 1 * *   (1st of each month at 09:00 UTC). See vercel.json.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { db, queryAll, queryOne, queryRun } from '@/lib/db';
import {
  ensureBillingSchema,
  PLAN_PRICES_VND,
  type Plan,
} from '@/lib/subscriptions';
import { generateInvoiceNumber, formatVatInvoice } from '@/lib/invoice';
import { sendEmail, isResendConfigured } from '@/lib/email';
import { logAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const VAT_RATE = 0.1;
const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || 'http://localhost:3000';

type SubscriptionRow = {
  user_id: number;
  plan: Plan;
  status: string;
};

type UserRow = {
  id: number;
  email: string;
  name: string | null;
};

type LatestInvoiceRow = {
  stripe_invoice_id: string | null;
  payos_order_code: string | null;
};

type IssuedRecord = {
  userId: number;
  email: string;
  invoiceNumber: string;
  gateway: 'stripe' | 'payos' | 'vietqr';
  amountVnd: number;
};

export async function GET(_req: NextRequest) {
  // Surface a hint for accidental GET probes — Vercel Cron uses POST here.
  return NextResponse.json(
    {
      error: 'method_not_allowed',
      hint: 'POST with Authorization: Bearer <CRON_SECRET>',
    },
    { status: 405 },
  );
}

export async function POST(req: NextRequest) {
  // 1. CRON_SECRET bearer auth.
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get('authorization') ?? '';
    const supplied = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (supplied !== cronSecret) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }

  await db.ready();
  await ensureBillingSchema();

  // 2. Pull every active paid subscription. Limit to pro/team — free has
  //    no monthly charge so issuing an invoice for it would always be a
  //    zero-subtotal row.
  const subs = await queryAll<SubscriptionRow>(
    `SELECT user_id, plan, status
       FROM subscriptions
       WHERE status = 'active'
         AND plan IN ('pro', 'team')`,
  );

  const dryRun = !isResendConfigured();

  const issued: IssuedRecord[] = [];
  const errors: Array<{ userId: number; email: string | null; error: string }> = [];
  const wouldHave: Array<{
    userId: number;
    email: string;
    invoiceNumber: string;
    plan: string;
    gateway: IssuedRecord['gateway'];
    totalVnd: number;
  }> = [];
  const nowIso = new Date().toISOString();

  for (const sub of subs) {
    try {
      const user = await queryOne<UserRow>(
        `SELECT id, email, name FROM users WHERE id = ?`,
        [sub.user_id],
      );
      if (!user) {
        errors.push({
          userId: sub.user_id,
          email: null,
          error: 'user_missing',
        });
        continue;
      }

      // Pick the gateway from the most recent invoice, falling back to
      // VietQR when there's no history (cold-start case for first-ever
      // bank-transfer confirms).
      const latest = await queryOne<LatestInvoiceRow>(
        `SELECT stripe_invoice_id, payos_order_code
           FROM invoices
           WHERE user_id = ?
           ORDER BY issued_at DESC
           LIMIT 1`,
        [sub.user_id],
      );
      const gateway: IssuedRecord['gateway'] = latest?.stripe_invoice_id
        ? 'stripe'
        : latest?.payos_order_code
          ? 'payos'
          : 'vietqr';

      // Compute price + VAT split. Round to the nearest VND — PayOS and
      // Stripe are both happy with integers, and so is the user.
      const monthlyVnd = PLAN_PRICES_VND[sub.plan]?.monthly ?? 0;
      if (monthlyVnd <= 0) {
        errors.push({
          userId: sub.user_id,
          email: user.email,
          error: 'plan_price_zero',
        });
        continue;
      }
      const vatVnd = Math.round(monthlyVnd * VAT_RATE);
      const amountVnd = monthlyVnd;
      const totalVnd = amountVnd + vatVnd;

      const invoiceNumber = await generateInvoiceNumber();
      const invoiceUrl = `${APP_URL}/api/billing/invoice/${encodeURIComponent(invoiceNumber)}`;

      // Dry-run path: log what would have happened without inserting
      // any rows or generating any side effects. Re-runs are safe
      // because nothing persists.
      if (dryRun) {
        console.log(
          `[cron/issue-monthly-invoices][dry-run] -> ${user.email}: ${invoiceNumber} (${sub.plan}, ${gateway}, ${totalVnd} VND)`,
        );
        wouldHave.push({
          userId: sub.user_id,
          email: user.email,
          invoiceNumber,
          plan: sub.plan,
          gateway,
          totalVnd,
        });
        continue;
      }

      // 3. Insert the invoice row. `status='paid'` because the underlying
      //    subscription was already paid for the current month — this
      //    cron is just emitting the statement.
      await queryRun(
        `INSERT INTO invoices (
            user_id, invoice_number, plan, amount_vnd, vat_vnd, currency,
            status, issued_at, paid_at
         ) VALUES (?, ?, ?, ?, ?, 'VND', 'paid', ?, ?)`,
        [
          sub.user_id,
          invoiceNumber,
          sub.plan,
          amountVnd,
          vatVnd,
          nowIso,
          nowIso,
        ],
      );

      // 4. Email the invoice. formatVatInvoice gives us the HTML + text
      //    copy; the PDF download link is appended inside the email body
      //    so the receipt itself is the email + the PDF is one click away.
      const vat = formatVatInvoice({
        invoiceNumber,
        userName: user.name,
        userEmail: user.email,
        plan: sub.plan,
        amountVnd,
        vatVnd,
        totalVnd,
        currency: 'VND',
        issuedAt: nowIso,
        invoiceUrl,
      });

      const result = await sendEmail({ to: user.email, ...vat });
      if (!result.sent) {
        errors.push({
          userId: sub.user_id,
          email: user.email,
          error: 'email_send_failed',
        });
        // Roll the invoice back so a retry doesn't double-issue. The
        // inverse INSERT/DELETE race is acceptable: concurrent runs of
        // the cron are unlikely on Vercel's single-instance cron, and a
        // duplicate invoice_number would also be caught by the UNIQUE
        // constraint at the DB layer.
        await queryRun(
          `DELETE FROM invoices WHERE invoice_number = ?`,
          [invoiceNumber],
        ).catch(() => undefined);
        continue;
      }

      // 5. Audit trail — billing-friendly signal so the admin console can
      //    see "X recurring invoices emitted this month".
      await logAudit({
        actorEmail: 'system@cron',
        action: 'invoice.recurring_issued',
        targetType: 'user',
        targetId: sub.user_id,
        metadata: {
          invoiceNumber,
          plan: sub.plan,
          gateway,
          amountVnd,
          vatVnd,
          totalVnd,
        },
      }).catch(() => undefined);

      issued.push({
        userId: sub.user_id,
        email: user.email,
        invoiceNumber,
        gateway,
        amountVnd,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(
        `[cron/issue-monthly-invoices] user ${sub.user_id} failed:`,
        err,
      );
      errors.push({
        userId: sub.user_id,
        email: null,
        error: message,
      });
    }
  }

  console.info('[cron/issue-monthly-invoices]', {
    now: nowIso,
    processed: subs.length,
    issued: issued.length,
    dryRun,
    errors: errors.length,
  });

  return NextResponse.json({
    ok: true,
    processed: subs.length,
    issued: issued.length,
    dryRun,
    errors,
    issuedRecords: issued,
    wouldHave,
  });
}
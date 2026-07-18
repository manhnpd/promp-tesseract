import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { db } from '@/lib/db';
import type { Plan } from '@/lib/subscriptions';

export const runtime = 'nodejs';

const Schema = z.object({
  plan: z.enum(['pro', 'team']),
});

const PRICES_VND: Record<Plan, number> = {
  free: 0,
  pro: 9 * 25_000, // ~225,000 VND
  team: 29 * 25_000, // ~725,000 VND
};

// vietqr.io image URL — public, no API key needed.
// Pattern: https://img.vietqr.io/image/{BANK}-{ACCOUNT}-{TEMPLATE}.png
// Optional query params: amount, addInfo, accountName, download.
// Reference: https://www.vietqr.io/
function buildVietQrImageUrl(args: {
  bankCode: string;
  accountNo: string;
  template: 'compact' | 'print' | 'qr_only';
  amountVnd: number;
  addInfo: string;
  accountName: string;
}): string {
  const params = new URLSearchParams();
  params.set('amount', String(args.amountVnd));
  params.set('addInfo', args.addInfo);
  params.set('accountName', args.accountName);
  return `https://img.vietqr.io/image/${args.bankCode}-${args.accountNo}-${args.template}.png?${params.toString()}`;
}

interface VietQrConfig {
  enabled: boolean;
  bankCode: string;
  accountNo: string;
  accountName: string;
  template: 'compact' | 'print' | 'qr_only';
}

function readConfig(): VietQrConfig {
  const bankCode = (process.env.VIETQR_BANK_CODE ?? '').toUpperCase();
  return {
    enabled: process.env.ENABLE_VIETQR === 'true',
    bankCode,
    accountNo: process.env.VIETQR_ACCOUNT_NO ?? '',
    accountName: process.env.VIETQR_ACCOUNT_NAME ?? '',
    template: (process.env.VIETQR_TEMPLATE as 'compact' | 'print' | 'qr_only') ?? 'compact',
  };
}

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }

  const cfg = readConfig();
  if (!cfg.enabled) {
    return NextResponse.json(
      {
        error: 'vietqr_disabled',
        message:
          'VietQR chưa được bật. Set ENABLE_VIETQR=true và cấu hình bank info.',
      },
      { status: 503 },
    );
  }
  if (!cfg.bankCode || !cfg.accountNo || !cfg.accountName) {
    return NextResponse.json(
      {
        error: 'vietqr_misconfigured',
        message:
          'Thiếu config ngân hàng. Set VIETQR_BANK_CODE (VCB/MB/TCB/...), VIETQR_ACCOUNT_NO, VIETQR_ACCOUNT_NAME.',
      },
      { status: 503 },
    );
  }

  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  const { plan } = parsed.data;
  const amountVnd = PRICES_VND[plan];
  const orderCode = `PT${Date.now()}${Math.floor(Math.random() * 100)}`.slice(0, 20);
  const addInfo = `PrompTesseract ${plan.toUpperCase()} ${orderCode}`.slice(0, 50);

  // Build the vietqr.io image URL — no API key, no local QR generation.
  // The amount + addInfo + accountName are passed as query params; the
  // bank app reads them off the QR when the user scans.
  const qrImageUrl = buildVietQrImageUrl({
    bankCode: cfg.bankCode,
    accountNo: cfg.accountNo,
    template: cfg.template,
    amountVnd,
    addInfo,
    accountName: cfg.accountName,
  });

  // Store the order in DB for admin reconciliation
  const sessionId = `vqr_${orderCode}`;
  const expiresAt = new Date(Date.now() + 900_000).toISOString();
  try {
    await db.ready();
    await db.queryRun(
      `INSERT INTO vietqr_payments
         (user_id, plan, amount_vnd, add_info, order_code, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [Number(user.id), plan, amountVnd, addInfo, orderCode, expiresAt],
    );
  } catch (err) {
    console.error('[VIETQR] failed to record payment:', err);
    // Non-fatal — QR still works, admin can confirm by addInfo code manually
  }

  return NextResponse.json({
    sessionId,
    orderCode,
    plan,
    amountVnd,
    bank: {
      code: cfg.bankCode,
      accountNo: cfg.accountNo,
      accountName: cfg.accountName,
    },
    addInfo,
    qrImageUrl,
    payUrl: `${process.env.NEXT_PUBLIC_APP_URL}/billing/vietqr-pay?session_id=${sessionId}&plan=${plan}`,
    expiresInSec: 900, // 15 min
  });
}

// Helper used by admin confirm endpoint
export { PRICES_VND };
export type { VietQrConfig };
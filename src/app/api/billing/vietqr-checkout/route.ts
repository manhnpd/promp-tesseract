import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import QRCode from 'qrcode';
import { dataGetUser } from '@/lib/data';
import { db, queryOne } from '@/lib/db';
import { setUserPlan, type Plan } from '@/lib/subscriptions';

export const runtime = 'nodejs';

const Schema = z.object({
  plan: z.enum(['pro', 'team']),
});

const PRICES_VND: Record<Plan, number> = {
  free: 0,
  pro: 9 * 25_000, // ~225,000 VND
  team: 29 * 25_000, // ~725,000 VND
};

const BANK_BIN: Record<string, string> = {
  // Map tên viết tắt → BIN code (theo VietQR spec)
  VCB: '970436', // Vietcombank
  TCB: '970407', // Techcombank
  MB: '970422', // MB Bank
  ACB: '970416', // Á Châu
  VTB: '970431', // Viettinbank
  BIDV: '970418', // BIDV
  TPB: '970423', // TPBank
  STB: '970403', // Sacombank
  HDB: '970437', // HDBank
  OCB: '970448', // OCB
  MSB: '970426', // MSB
  SHB: '970443', // SHB
};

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
  if (!BANK_BIN[cfg.bankCode] || !cfg.accountNo || !cfg.accountName) {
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
  const orderCode = `PO${Date.now()}${Math.floor(Math.random() * 100)}`.slice(0, 20);
  const addInfo = `PromptOptimizer ${plan.toUpperCase()} ${orderCode}`.slice(0, 50);

  // Build VietQR EMVCo string (the canonical Vietnamese QR format)
  // Reference: https://github.com/nhtc/VietQR-spec
  // We'll use the simplified structure that all major bank apps parse.
  const qrString = buildVietQrString({
    bankBin: BANK_BIN[cfg.bankCode],
    accountNo: cfg.accountNo,
    amountVnd,
    addInfo,
    template: cfg.template,
  });

  // Render as data URL (PNG) so the page can show it as <img>
  const qrDataUrl = await QRCode.toDataURL(qrString, {
    margin: 2,
    width: 320,
    color: { dark: '#000000', light: '#FFFFFF' },
    errorCorrectionLevel: 'M',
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
      bin: BANK_BIN[cfg.bankCode],
      accountNo: cfg.accountNo,
      accountName: cfg.accountName,
    },
    addInfo,
    qrDataUrl,
    payUrl: `${process.env.NEXT_PUBLIC_APP_URL}/billing/vietqr-pay?session_id=${sessionId}&plan=${plan}`,
    expiresInSec: 900, // 15 min
  });
}

/**
 * Build a VietQR-compliant QR string (NAPAS IBFT v2 spec, simplified).
 * Most Vietnamese bank apps accept this format without bank-specific templates.
 *
 * Format overview:
 *   [payload format] [merchant account info] [transaction amount] [addInfo] [checksum]
 */
function buildVietQrString(p: {
  bankBin: string;
  accountNo: string;
  amountVnd: number;
  addInfo: string;
  template: 'compact' | 'print' | 'qr_only';
}): string {
  const t = buildTlvPayload(p);
  // Append CRC (placeholder — we'll compute over final string before appending)
  return t + '6304' + computeCrc16(t + '6304');
}

function buildTlvPayload(p: {
  bankBin: string;
  accountNo: string;
  amountVnd: number;
  addInfo: string;
  template: string;
}): string {
  const parts: string[] = [];

  // ID 00 — Payload Format Indicator
  parts.push(tlv('00', '01'));

  // ID 01 — Point of Initiation Method (12 = dynamic QR with amount)
  parts.push(tlv('01', '12'));

  // ID 38 — Merchant Account Information (NAPAS IBFT v2)
  // Sub-ID 00: GUID (16 zeros) — placeholder
  const merchantAcct =
    tlv('00', 'A000000727') +
    tlv('01', p.bankBin) +
    tlv('02', p.accountNo);
  parts.push(tlv('38', merchantAcct));

  // ID 52 — Merchant Category Code (0000 = unspecified)
  parts.push(tlv('52', '0000'));

  // ID 53 — Transaction Currency (704 = VND)
  parts.push(tlv('53', '704'));

  // ID 54 — Transaction Amount (omit if 0)
  if (p.amountVnd > 0) {
    parts.push(tlv('54', String(p.amountVnd)));
  }

  // ID 58 — Country Code
  parts.push(tlv('58', 'VN'));

  // ID 62 — Additional Data Field Template
  // Sub-ID 08: Purpose of Transaction (free text — appears in bank app)
  const addInfo =
    p.addInfo
      .normalize('NFC')
      .slice(0, 50)
      // VietQR uses latin-1-ish; safer to ASCII
      .replace(/[^A-Za-z0-9 \-_.]/g, '');
  const addInfoField = tlv('08', addInfo);
  parts.push(tlv('62', addInfoField));

  // No template-specific sub-tag for simplicity; bank apps infer from BIN

  return parts.join('');
}

function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return id + len + value;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) — required by EMVCo */
function computeCrc16(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// Helper used by admin confirm endpoint
export { BANK_BIN, PRICES_VND };
export type { VietQrConfig };
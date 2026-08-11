import { NextResponse, type NextRequest } from 'next/server';
import { logAudit, ensureAuditTable } from '@/lib/repos/audit';
import { AB_COOKIE, isAbVariant } from '@/lib/ab';

export const runtime = 'nodejs';

/**
 * POST /api/ab/exposure — records a variant exposure event to audit_log.
 * Idempotent within a single page load (client dedupes via sessionStorage).
 */
export async function POST(req: NextRequest) {
  await ensureAuditTable();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const { variant, page = '/', sessionId } = (body ?? {}) as {
    variant?: string;
    page?: string;
    sessionId?: string;
  };

  if (!isAbVariant(variant)) {
    return NextResponse.json({ error: 'invalid_variant' }, { status: 400 });
  }

  const cookieVariant = req.cookies.get(AB_COOKIE)?.value;
  // Use cookie variant if present (server-authoritative), else body
  const finalVariant = isAbVariant(cookieVariant) ? cookieVariant : variant;

  try {
    await logAudit({
      action: 'ab_exposure',
      targetType: 'system',
      targetId: `${page}#${finalVariant}`,
      metadata: { variant: finalVariant, page, sessionId, ts: new Date().toISOString() },
      ip:
        req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
        req.headers.get('x-real-ip') ??
        undefined,
    });
  } catch (err) {
    console.error('[ab/exposure] logAudit failed:', err);
    return NextResponse.json({ error: 'log_failed' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, variant: finalVariant });
}
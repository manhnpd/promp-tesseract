import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { computeCsrfToken } from '@/lib/security/csrf';

export const dynamic = 'force-dynamic';

const TTL_MS = 5 * 60 * 1000;

export async function GET() {
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  // The token is bound to the /api/csrf endpoint and GET method.
  // Client should call this before each state-changing request, then
  // send the returned token as X-CSRF-Token header.
  const token = await computeCsrfToken(String(session.userId), '/api/csrf', 'GET');
  return NextResponse.json(
    { token, expiresAt: Date.now() + TTL_MS },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

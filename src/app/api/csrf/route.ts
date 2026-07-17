import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { computeCsrfToken } from '@/lib/security/csrf';

export const dynamic = 'force-dynamic';

const TTL_MS = 5 * 60 * 1000;

export async function GET() {
  const session = await getSession();
  if (!session.sessionId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  // The token is bound to the /api/csrf endpoint, the GET method,
  // and the sessionId (not the userId) — so a stolen sessionId
  // bound to /api/csrf can only be used for that endpoint, and a
  // sessionId stolen from a different session can't be used here.
  const token = await computeCsrfToken(session.sessionId, '/api/csrf', 'GET');
  return NextResponse.json(
    { token, expiresAt: Date.now() + TTL_MS },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

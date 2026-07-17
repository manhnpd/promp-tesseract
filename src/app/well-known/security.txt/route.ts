import { SECURITY_TXT } from '@/lib/security/security-txt';

export const dynamic = 'force-static';

export function GET() {
  return new Response(SECURITY_TXT, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import {
  buildAuthorizeUrl,
  generateState,
  isProviderConfigured,
  stateCookieName,
  type OAuthProvider,
} from '@/lib/oauth';

export const runtime = 'nodejs';

const VALID_PROVIDERS: OAuthProvider[] = ['google', 'github'];

/**
 * GET /api/auth/oauth/[provider]
 * Initiates OAuth flow: generate state, set httpOnly cookie, redirect
 * to provider's authorize URL.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params;
  if (!VALID_PROVIDERS.includes(provider as OAuthProvider)) {
    return NextResponse.json({ error: 'unknown_provider' }, { status: 404 });
  }
  const typedProvider = provider as OAuthProvider;

  if (!isProviderConfigured(typedProvider)) {
    const pretty = typedProvider.charAt(0).toUpperCase() + typedProvider.slice(1);
    return NextResponse.json(
      {
        error: 'oauth_not_configured',
        message: `${pretty} chưa được cấu hình. Thêm ${typedProvider.toUpperCase()}_CLIENT_ID + ${typedProvider.toUpperCase()}_CLIENT_SECRET vào env.`,
      },
      { status: 503 },
    );
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const state = generateState();

  // Persist state in httpOnly cookie. We'll compare it on callback.
  const cookieStore = await cookies();
  cookieStore.set(stateCookieName(), state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600, // 10 min — OAuth flow should complete quickly
  });

  const authorizeUrl = buildAuthorizeUrl(typedProvider, state, appUrl);
  return NextResponse.redirect(authorizeUrl);
}
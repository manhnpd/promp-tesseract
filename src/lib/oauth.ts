/**
 * OAuth helpers — initiates the authorization-code flow with state
 * (CSRF protection) stored in an httpOnly cookie.
 *
 * Each provider has:
 *   - authorizeUrl(): where to redirect the user
 *   - exchangeCode(): exchange code for access_token, fetch user info
 */

const STATE_COOKIE = 'oauth_state';

export type OAuthProvider = 'google' | 'github';

export interface OAuthUserInfo {
  provider: OAuthProvider;
  providerId: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

interface ProviderConfig {
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scope: string;
}

function readConfig(provider: OAuthProvider): ProviderConfig | null {
  if (provider === 'google') {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) return null;
    return {
      clientId,
      clientSecret,
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
      scope: 'openid email profile',
    };
  }
  if (provider === 'github') {
    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;
    if (!clientId || !clientSecret) return null;
    return {
      clientId,
      clientSecret,
      authorizeUrl: 'https://github.com/login/oauth/authorize',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      userInfoUrl: 'https://api.github.com/user',
      scope: 'read:user user:email',
    };
  }
  return null;
}

export function isProviderConfigured(provider: OAuthProvider): boolean {
  return readConfig(provider) !== null;
}

/**
 * Generate a random state token for CSRF protection.
 * Stored in httpOnly cookie, compared on callback.
 */
export function generateState(): string {
  const bytes = new Uint8Array(32);
  // Web Crypto is available in Node 20+ and edge runtime
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function stateCookieName(): string {
  return STATE_COOKIE;
}

/**
 * Build the authorization URL the user should be redirected to.
 */
export function buildAuthorizeUrl(
  provider: OAuthProvider,
  state: string,
  appUrl: string,
): string {
  const cfg = readConfig(provider);
  if (!cfg) throw new Error(`OAuth provider ${provider} not configured`);
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: `${appUrl}/api/auth/oauth/${provider}/callback`,
    response_type: 'code',
    scope: cfg.scope,
    state,
    prompt: 'select_account',
  });
  // GitHub: also request access_type (no-op but harmless)
  if (provider === 'github') params.set('allow_signup', 'true');
  return `${cfg.authorizeUrl}?${params.toString()}`;
}

interface TokenResponse {
  access_token: string;
  token_type?: string;
  scope?: string;
  id_token?: string; // Google only
}

export async function exchangeCodeForUser(
  provider: OAuthProvider,
  code: string,
  appUrl: string,
): Promise<OAuthUserInfo> {
  const cfg = readConfig(provider);
  if (!cfg) throw new Error(`OAuth provider ${provider} not configured`);

  const redirectUri = `${appUrl}/api/auth/oauth/${provider}/callback`;

  // Exchange code for access_token
  const tokenRes = await fetch(cfg.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
  });
  if (!tokenRes.ok) {
    throw new Error(`Token exchange failed: ${tokenRes.status} ${await tokenRes.text()}`);
  }
  const tokenData = (await tokenRes.json()) as TokenResponse;
  const accessToken = tokenData.access_token;
  if (!accessToken) throw new Error('No access_token in token response');

  // Fetch user info
  if (provider === 'google') {
    const userRes = await fetch(cfg.userInfoUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!userRes.ok) throw new Error(`Google userinfo failed: ${userRes.status}`);
    const u = (await userRes.json()) as {
      sub: string;
      email: string;
      email_verified?: boolean;
      name?: string;
      given_name?: string;
      family_name?: string;
      picture?: string;
    };
    return {
      provider: 'google',
      providerId: u.sub,
      email: u.email.toLowerCase(),
      name: u.name ?? ([u.given_name, u.family_name].filter(Boolean).join(' ') || null),
      avatarUrl: u.picture ?? null,
    };
  }

  // GitHub
  const userRes = await fetch(cfg.userInfoUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': 'PromptOptimizer',
    },
  });
  if (!userRes.ok) throw new Error(`GitHub userinfo failed: ${userRes.status}`);
  const u = (await userRes.json()) as {
    id: number;
    login: string;
    name: string | null;
    email: string | null;
    avatar_url: string | null;
  };
  // GitHub may not return email in /user if it's private — fall back to /user/emails
  let email = u.email;
  if (!email) {
    const emailsRes = await fetch('https://api.github.com/user/emails', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'User-Agent': 'PromptOptimizer',
      },
    });
    if (emailsRes.ok) {
      const emails = (await emailsRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const primary = emails.find((e) => e.primary && e.verified);
      email = primary?.email ?? emails[0]?.email ?? null;
    }
  }
  if (!email) throw new Error('GitHub account has no verified email');
  return {
    provider: 'github',
    providerId: String(u.id),
    email: email.toLowerCase(),
    name: u.name ?? u.login,
    avatarUrl: u.avatar_url ?? null,
  };
}
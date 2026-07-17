import Link from 'next/link';
import { cookies } from 'next/headers';
import { getIronSession } from 'iron-session';
import { Sparkles } from 'lucide-react';
import { AccountMenu } from '@/components/auth/AccountMenu';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { MobileMenu } from '@/components/ui/MobileMenu';
import { TokenUsageBadge } from '@/components/billing/TokenUsageBadge';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { validateSession } from '@/lib/repos/session';
import { findUserById } from '@/lib/auth-utils';

// Inline iron-session here so this server component does NOT pull in
// `@/lib/data` (which transitively imports `node:fs` via `db.ts`). The
// session now only carries `sessionId`; the DB row is the source of
// truth. validateSession + findUserById are the only DB calls.

const SESSION_PASSWORD =
  process.env.SESSION_PASSWORD ??
  'dev-only-change-me-in-production-please-32chars-min!!';

const sessionOptions = {
  password: SESSION_PASSWORD,
  cookieName: 'pt_session',
  cookieOptions: {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  },
};

interface MiniSession {
  sessionId?: string;
}

async function getCurrentUser() {
  const c = await cookies();
  const session = await getIronSession<MiniSession>(c, sessionOptions);
  if (!session.sessionId) return null;
  const valid = await validateSession(session.sessionId);
  if (!valid.ok) return null;
  const u = await findUserById(valid.session.userId);
  if (!u) return null;
  return {
    id: String(u.id),
    email: u.email,
    name: u.name ?? null,
  };
}

export async function Header() {
  const user = await getCurrentUser();
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);

  return (
    <header className="sticky top-0 z-40 w-full border-b-0 bg-background">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="hidden sm:inline">PrompTesseract</span>
        </Link>
        <nav className="hidden items-center gap-5 text-sm text-muted-foreground md:flex">
          <Link href="/templates" className="hover:text-foreground transition">
            {t('nav.templates')}
          </Link>
          <Link href="/gallery" className="hover:text-foreground transition">
            {t('nav.gallery')}
          </Link>
          <Link href="/marketplace" className="hover:text-foreground transition">
            {t('nav.market')}
          </Link>
          <Link href="/teams" className="hover:text-foreground transition">
            {t('nav.teams')}
          </Link>
          <Link href="/batch" className="hover:text-foreground transition">
            {t('nav.batch')}
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <div className="hidden md:block">
            <TokenUsageBadge />
          </div>
          <div className="hidden md:block">
            <LanguageSwitcher />
          </div>
          <div className="hidden md:block">
            <ThemeToggle />
          </div>
          <div className="hidden md:block">
            <AccountMenu />
          </div>
          <MobileMenu user={user ? { id: user.id, email: user.email, name: user.name } : null} />
        </div>
      </div>
    </header>
  );
}
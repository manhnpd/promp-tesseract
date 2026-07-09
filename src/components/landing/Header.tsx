import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { AccountMenu } from '@/components/auth/AccountMenu';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { MobileMenu } from '@/components/ui/MobileMenu';
import { TokenUsageBadge } from '@/components/billing/TokenUsageBadge';
import { dataGetUser } from '@/lib/data';

export async function Header() {
  const user = await dataGetUser();

  return (
    <header className="sticky top-0 z-40 w-full border-b-0 bg-background">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="hidden sm:inline">Prompt Optimizer</span>
        </Link>
        <nav className="hidden items-center gap-5 text-sm text-muted-foreground md:flex">
          <Link href="/chat" className="inline-flex items-center gap-1 hover:text-foreground transition">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            AI Chat
          </Link>
          <Link href="/templates" className="hover:text-foreground transition">
            Templates
          </Link>
          <Link href="/gallery" className="hover:text-foreground transition">
            Gallery
          </Link>
          <Link href="/marketplace" className="hover:text-foreground transition">
            Market
          </Link>
          <Link href="/teams" className="hover:text-foreground transition">
            Teams
          </Link>
          <Link href="/batch" className="hover:text-foreground transition">
            Batch
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <div className="hidden md:block">
            <TokenUsageBadge />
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
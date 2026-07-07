import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { AccountMenu } from '@/components/auth/AccountMenu';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { MobileMenu } from '@/components/ui/MobileMenu';
import { TokenUsageBadge } from '@/components/billing/TokenUsageBadge';

export function Header() {
  return (
    <header className="sticky top-0 z-40 w-full border-b-0 bg-background/70 backdrop-blur-md backdrop-saturate-180 supports-[backdrop-filter]:bg-background/40">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="hidden sm:inline">Prompt Optimizer</span>
        </Link>
        <nav className="hidden items-center gap-5 text-sm text-muted-foreground md:flex">
          <Link href="/gallery" className="hover:text-foreground transition">
            Gallery
          </Link>
          <Link href="/batch" className="hover:text-foreground transition">
            Batch
          </Link>
          <Link href="/prompts/image" className="hover:text-foreground transition">
            Image
          </Link>
          <Link href="/prompts/chain" className="hover:text-foreground transition">
            Chain
          </Link>
          <Link href="/for/marketers" className="hover:text-foreground transition">
            Marketing
          </Link>
          <Link href="/for/developers" className="hover:text-foreground transition">
            Dev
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
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}

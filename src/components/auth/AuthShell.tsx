'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';
import { Sparkles, Check } from 'lucide-react';

interface Benefit {
  text: string;
}

interface Props {
  children: React.ReactNode;
  mode: 'login' | 'signup';
  brandTagline?: string;
  brandHeadline: string;
  brandDescription: string;
  benefits: Benefit[];
  brandFooter?: string;
}

/**
 * Split layout for /login and /signup.
 *
 * Left (desktop only): gradient brand panel with logo, headline,
 *   benefits checklist, social proof.
 * Right (all viewports): auth form panel — passes children through.
 *
 * On mobile (< lg breakpoint) the brand panel hides and the form
 * takes full width.
 */
export function AuthShell({
  children,
  mode: _mode,
  brandTagline = 'PROMPTESSERACT · KHÔNG GIAN LÀM VIỆC PROMPT',
  brandHeadline,
  brandDescription,
  benefits,
  brandFooter,
}: Props) {
  const { t } = useT();
  return (
    <main className="relative isolate min-h-[calc(100vh-4rem)] overflow-hidden">
      {/* Decorative gradient orbs — visible on right side too */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -right-40 h-96 w-96 rounded-full bg-primary/20 blur-3xl lg:hidden"
      />

      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-7xl lg:grid-cols-2">
        {/* Left brand panel — desktop only */}
        <div className="relative hidden overflow-hidden bg-gradient-to-br from-violet-600 via-fuchsia-500 to-orange-400 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
          {/* Decorative blur orbs */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-white/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 right-0 h-96 w-96 rounded-full bg-yellow-300/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/3 h-64 w-64 -translate-y-1/2 rounded-full bg-pink-300/30 blur-3xl"
          />

          <div className="relative">
            {/* Logo */}
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg px-1 text-white transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 backdrop-blur-sm">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-xl font-bold tracking-tight">PrompTesseract</span>
            </Link>

            <p className="mt-4 text-xs font-medium uppercase tracking-wider text-white/70">
              {brandTagline}
            </p>
          </div>

          <div className="relative">
            <h1 className="text-balance text-4xl font-bold leading-tight tracking-tight text-white xl:text-5xl">
              {brandHeadline}
            </h1>
            <p className="mt-4 max-w-md text-pretty text-base leading-relaxed text-white/85">
              {brandDescription}
            </p>

            <ul className="mt-8 space-y-3">
              {benefits.map((b, i) => (
                <li key={i} className="flex items-start gap-2.5 text-white/90">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/20 backdrop-blur-sm"
                  >
                    <Check className="h-3 w-3 text-white" strokeWidth={3} />
                  </span>
                  <span className="text-sm leading-relaxed">{b.text}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="relative text-xs text-white/70">
            {brandFooter ??
              'Được các nhà phát triển độc lập và đội ngũ sản phẩm trên toàn thế giới tin dùng.'}
          </p>
        </div>

        {/* Right form panel */}
        <div className="flex items-center justify-center px-4 py-10 sm:px-8 sm:py-12 lg:px-12 xl:px-16">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </div>

      {/* Mobile logo (visible when brand panel hidden) */}
      <div className="absolute top-4 left-4 lg:hidden">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-lg px-1"
        >
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-primary to-pink-500 text-primary-foreground">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-sm font-bold">PrompTesseract</span>
        </Link>
      </div>
    </main>
  );
}
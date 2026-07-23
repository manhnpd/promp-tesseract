import Link from 'next/link';
import { ArrowLeft, History } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import RecentTemplates from './RecentTemplates';

export const dynamic = 'force-dynamic';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Recently used · Templates · PrompTesseract · PrompTesseract` };
}


/**
 * Standalone page for "Recently used" templates. The category grid
 * on /templates stays focused on discovery; this page is the
 * history / "what I just opened" view.
 */
export default function RecentTemplatesPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold sm:text-4xl">
              <History className="h-7 w-7 text-primary" />
              Recently used
            </h1>
            <p className="mt-2 text-muted-foreground">
              Lịch sử các template bạn đã dùng gần đây. Lưu trong
              localStorage của bạn.
            </p>
          </div>
          <Link
            href="/templates"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-sm font-medium text-muted-foreground transition hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Browse templates
          </Link>
        </div>

        <div className="mt-10">
          <RecentTemplates />
        </div>
      </main>
      <LandingFooter />
    </>
  );
}

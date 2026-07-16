'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';

export function Footer() {
  const { t } = useT();
  return (
    <footer className="glass-frost-bar border-t">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row">
        <div>
          {t('footer.copyright').replace('{year}', String(new Date().getFullYear()))}
        </div>
        <div className="flex gap-4">
          <Link href="#features" className="hover:text-foreground">{t('features.title')}</Link>
          <Link href="#how" className="hover:text-foreground">{t('how.title')}</Link>
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}

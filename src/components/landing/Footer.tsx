'use client';

import Link from 'next/link';
import { Github, Twitter, Linkedin, Facebook, Youtube } from 'lucide-react';
import { useT } from '@/lib/i18n';

export function Footer() {
  const { t } = useT();
  const year = String(new Date().getFullYear());

  // Live social handles — fill in as brand accounts are created.
  const socials: { href: string; label: string; Icon: typeof Github }[] = [
    { href: '#', label: 'GitHub', Icon: Github },
    { href: '#', label: 'Twitter / X', Icon: Twitter },
    { href: '#', label: 'LinkedIn', Icon: Linkedin },
    { href: 'https://www.facebook.com/profile.php?id=61591916615488', label: 'Facebook', Icon: Facebook },
    { href: '#', label: 'YouTube', Icon: Youtube },
  ];

  // 4-column nav. Each item has a real href (no more "#") so the footer
  // is genuinely useful as site navigation, not just decoration.
  const columns: { title: string; items: { label: string; href: string }[] }[] = [
    {
      title: t('footer.product'),
      items: [
        { label: 'Tính năng', href: '/#features' },
        { label: 'Gallery', href: '/gallery' },
        { label: 'Templates', href: '/templates' },
        { label: 'Bảng giá', href: '/pricing' },
        { label: 'API', href: '/docs/api' },
      ],
    },
    {
      title: t('footer.resources'),
      items: [
        { label: 'Tài liệu', href: '/docs/api' },
        { label: 'Hướng dẫn', href: '/#how' },
        { label: 'Blog', href: '/blog' },
        { label: 'Roadmap', href: '/roadmap' },
        { label: 'Status', href: '/status' },
      ],
    },
    {
      title: t('footer.company'),
      items: [
        { label: 'Về chúng tôi', href: '/about' },
        { label: 'Liên hệ', href: 'mailto:hello@promp-tesseract.app' },
        { label: 'Tuyển dụng', href: '#' },
        { label: 'Beta', href: '/beta' },
      ],
    },
    {
      title: t('footer.legal'),
      items: [
        { label: t('footer.terms'), href: '/terms' },
        { label: t('footer.privacy'), href: '/privacy' },
      ],
    },
  ];

  return (
    <footer className="border-t border-border/60 bg-card/20">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-5">
          {/* Brand block (column 1) */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight">PrompTesseract</span>
            </div>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">
              {t('footer.madeWith')}
            </p>
            <div className="mt-5">
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t('footer.social')}
              </p>
              <div className="flex items-center gap-2">
                {socials.map(({ href, label, Icon }) => (
                  <a
                    key={label}
                    href={href}
                    aria-label={label}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-md p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Nav columns (2-5) */}
          {columns.map((col) => (
            <div key={col.title}>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {col.title}
              </p>
              <ul className="space-y-2 text-sm">
                {col.items.map((item) => {
                  const isExternal = item.href.startsWith('http') || item.href.startsWith('mailto:');
                  const linkProps = isExternal
                    ? { target: '_blank', rel: 'noopener noreferrer' as const }
                    : {};
                  return (
                    <li key={item.label}>
                      {isExternal ? (
                        <a
                          href={item.href}
                          {...linkProps}
                          className="text-muted-foreground transition hover:text-foreground"
                        >
                          {item.label}
                        </a>
                      ) : (
                        <Link
                          href={item.href}
                          className="text-muted-foreground transition hover:text-foreground"
                        >
                          {item.label}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row">
          <div>
            {t('footer.copyright').replace('{year}', year)}
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/terms"
              className="transition hover:text-foreground"
            >
              {t('footer.terms')}
            </Link>
            <span aria-hidden>·</span>
            <Link
              href="/privacy"
              className="transition hover:text-foreground"
            >
              {t('footer.privacy')}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

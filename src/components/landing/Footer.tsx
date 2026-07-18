'use client';

import Link from 'next/link';
import { Github, Twitter, Linkedin, Facebook, Youtube } from 'lucide-react';
import { useT } from '@/lib/i18n';

export function Footer() {
  const { t } = useT();
  const year = String(new Date().getFullYear());

  // TODO: replace "#" with real social handles when brand accounts are created.
  const socials: { href: string; label: string; Icon: typeof Github }[] = [
    { href: '#', label: 'GitHub', Icon: Github },
    { href: '#', label: 'Twitter / X', Icon: Twitter },
    { href: '#', label: 'LinkedIn', Icon: Linkedin },
    { href: 'https://www.facebook.com/profile.php?id=61591916615488', label: 'Facebook', Icon: Facebook },
    { href: '#', label: 'YouTube', Icon: Youtube },
  ];

  return (
    <footer className="glass-frost-bar border-t">
      <div className="mx-auto max-w-6xl px-4 py-10">
        {/* "Backed by" placeholder */}
        <div className="mb-6 flex flex-col items-center justify-center gap-2 border-b border-border/60 pb-6 text-center">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {t('footer.backedBy')}
          </p>
          {/* TODO: replace placeholders with real logo wall when backers confirmed */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-sm font-semibold text-muted-foreground/70">
            <span>Maker Community VN</span>
            <span aria-hidden>·</span>
            <span>AI Builders VN</span>
            <span aria-hidden>·</span>
            <span>Prompt Engineers VN</span>
          </div>
        </div>

        <div className="grid gap-8 md:grid-cols-4">
          <div>
            <div className="font-semibold">PrompTesseract</div>
            <p className="mt-2 text-sm text-muted-foreground">
              {t('footer.madeWith')}
            </p>
            <div className="mt-4">
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t('footer.social')}
              </p>
              <div className="flex items-center gap-3 text-muted-foreground">
                {socials.map(({ href, label, Icon }) => (
                  <a
                    key={label}
                    href={href}
                    aria-label={label}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-md p-1.5 transition hover:bg-secondary hover:text-foreground"
                  >
                    <Icon className="h-4 w-4" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          <FooterColumn titleKey="footer.product" itemsKey="footer.product.items" />
          <FooterColumn titleKey="footer.resources" itemsKey="footer.resources.items" />
          <FooterColumn titleKey="footer.company" itemsKey="footer.company.items" />
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-border/60 pt-6 text-sm text-muted-foreground sm:flex-row">
          <div>{t('footer.copyright').replace('{year}', year)}</div>
          <div className="flex gap-4">
            <Link href="#features" className="hover:text-foreground">{t('features.title')}</Link>
            <Link href="#how" className="hover:text-foreground">{t('how.title')}</Link>
            <Link href="/pricing" className="hover:text-foreground">{t('common.pricing')}</Link>
            <Link href="/terms" className="hover:text-foreground">{t('footer.terms')}</Link>
            <Link href="/privacy" className="hover:text-foreground">{t('footer.privacy')}</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ titleKey, itemsKey }: { titleKey: string; itemsKey: string }) {
  const { t } = useT();
  // Items come as a comma-separated string in the dict, so we split + localize the title only.
  const raw = t(itemsKey);
  const items = raw.split(',').map((s) => s.trim()).filter(Boolean);
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {t(titleKey)}
      </p>
      <ul className="space-y-1.5 text-sm">
        {items.map((label) => (
          <li key={label}>
            <Link href="#" className="text-muted-foreground hover:text-foreground">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
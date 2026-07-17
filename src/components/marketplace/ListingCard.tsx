'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';
import { ShoppingCart, Eye, Sparkles } from 'lucide-react';
import type { MarketplaceListing } from '@/lib/marketplace/queries';

interface Props {
  listing: MarketplaceListing;
}

function formatPrice(cents: number, currency: string): string {
  const amount = cents / 100;
  if (currency === 'vnd') return `${amount.toLocaleString('vi-VN')}₫`;
  return `$${amount.toFixed(2)}`;
}

export function ListingCard({ listing }: Props) {
  const { t } = useT();
  const preview = listing.prompt_body.split('\n').slice(0, listing.preview_lines).join('\n');

  return (
    <Link
      href={`/marketplace/${listing.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card/60 transition hover:border-primary/40 hover:shadow-lg"
    >
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-br from-purple-500/30 via-pink-500/20 to-amber-500/20">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        <Sparkles className="absolute right-3 top-3 h-5 w-5 text-white/90" />
        <div className="absolute bottom-3 left-3 right-3">
          <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
            {listing.category}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-1 text-base font-semibold group-hover:text-primary">
          {listing.title}
        </h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">{listing.description}</p>
        <pre className="line-clamp-3 whitespace-pre-wrap rounded-lg border border-border/60 bg-secondary/30 p-2 text-[11px] leading-relaxed text-foreground/80">
          {preview}
        </pre>

        {listing.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {listing.tags.slice(0, 3).map((t) => (
              <span key={t} className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                #{t}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-3">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3 w-3" /> {listing.view_count}
            </span>
            <span className="inline-flex items-center gap-1">
              <ShoppingCart className="h-3 w-3" /> {listing.purchase_count}
            </span>
          </div>
          <span className="text-lg font-bold text-primary tabular-nums">
            {formatPrice(listing.price_cents, listing.currency)}
          </span>
        </div>
      </div>
    </Link>
  );
}
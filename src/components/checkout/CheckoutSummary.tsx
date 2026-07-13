import { Receipt, ShieldCheck, User } from 'lucide-react';
import type { MarketplaceListing } from '@/lib/marketplace/queries';
import { splitAmount, PLATFORM_FEE_BPS } from '@/lib/marketplace/fee';
import { cn } from '@/lib/utils';

interface CheckoutSummaryProps {
  listing: MarketplaceListing;
}

/**
 * Server-rendered summary panel shown on `/checkout/[listingId]`.
 *
 * Displays: seller (name + email), listing title, category badge, base price,
 * platform fee (30%), total. The seller + total numbers are immutable once
 * rendered — only the buyer-side state (provider picker, T&C agree) lives in
 * the client child component.
 */
export function CheckoutSummary({ listing }: CheckoutSummaryProps) {
  const { platformFeeCents, sellerNetCents } = splitAmount(listing.price_cents);

  return (
    <aside className="space-y-4">
      {/* Listing snapshot */}
      <div className="rounded-2xl border border-border bg-card/60 p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
              {listing.category}
            </span>
            <h2 className="mt-2 text-lg font-bold leading-snug">{listing.title}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <User className="h-3 w-3" />
              Bởi {listing.seller_name ?? listing.seller_email}
            </p>
          </div>
        </div>
      </div>

      {/* Price breakdown */}
      <div className="rounded-2xl border border-border bg-card/60 p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Receipt className="h-4 w-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Chi tiết thanh toán
          </h3>
        </div>

        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">Giá prompt</dt>
            <dd className="font-medium tabular-nums">{formatPrice(listing.price_cents, listing.currency)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-muted-foreground">
              Phí nền tảng ({PLATFORM_FEE_BPS / 100}%)
            </dt>
            <dd className="font-medium tabular-nums">{formatPrice(platformFeeCents, listing.currency)}</dd>
          </div>
          <div className="border-t border-border/60 pt-2">
            <div className="flex items-baseline justify-between">
              <dt className="text-base font-semibold">Tổng</dt>
              <dd className="text-xl font-bold tabular-nums text-primary">
                {formatPrice(listing.price_cents, listing.currency)}
              </dd>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Seller nhận {formatPrice(sellerNetCents, listing.currency)} sau khi trừ phí nền tảng.
            </p>
          </div>
        </dl>
      </div>

      {/* Trust strip */}
      <div className="flex items-start gap-2 rounded-2xl border border-border/60 bg-secondary/30 p-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
        <p>
          Thanh toán an toàn qua VNPay/MoMo (ngân hàng/ví VN) hoặc SePay
          (chuyển khoản). Stripe không hỗ trợ merchant tại VN nên đã bỏ. License vĩnh viễn;
          truy cập nội dung ngay khi IPN xác nhận.
        </p>
      </div>

      {listing.currency !== 'vnd' ? (
        <p className={cn('rounded-2xl border border-amber-500/40 bg-amber-500/5 p-3 text-xs text-amber-700 dark:text-amber-300')}>
          Listing định giá bằng USD. VNPay/MoMo/SePay chỉ hỗ trợ VND — Stripe đã bỏ vì không hỗ trợ merchant VN.
          Anh/chị cần liên hệ seller đổi giá sang VND, hoặc admin bật thêm cổng thanh toán USD.
        </p>
      ) : null}
    </aside>
  );
}

/**
 * Local copy of formatPrice(cents, currency). Kept colocated to avoid creating
 * a shared module just for two callers — marketplace/[id]/page.tsx and
 * checkout/[listingId]/page.tsx already duplicate this exact function.
 */
function formatPrice(cents: number, currency: string): string {
  const amount = cents / 100;
  if (currency === 'vnd') return `${amount.toLocaleString('vi-VN')}₫`;
  return `$${amount.toFixed(2)}`;
}

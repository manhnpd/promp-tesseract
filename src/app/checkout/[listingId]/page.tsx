import { notFound, redirect } from 'next/navigation';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetListing } from '@/lib/marketplace/queries';
import { dataGetUser } from '@/lib/data';
import { CheckoutSummary } from '@/components/checkout/CheckoutSummary';
import { CheckoutClientLazy } from '@/components/checkout/CheckoutClientLazy';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ listingId: string }>;
}

/**
 * `/checkout/[listingId]` — buyer reviews a marketplace listing, picks a
 * payment method, agrees to T&C, and confirms. Reuses the same payment
 * create endpoints as the inline buttons on `/marketplace/[id]` (now
 * replaced with a single "Mua ngay" CTA pointing here).
 */
export default async function CheckoutPage({ params }: PageProps) {
  const listingId = Number((await params).listingId);
  if (!Number.isFinite(listingId)) notFound();

  // Anonymous buyers can still see the page (login enforced client-side on
  // submit). Logged-in buyer is needed for the cannot-buy-own guard.
  const buyer = await dataGetUser();

  const listing = await dataGetListing(listingId, buyer ? Number(buyer.id) : 0);
  if (!listing) notFound();
  if (listing.status !== 'published') notFound();
  if (buyer && listing.seller_id === Number(buyer.id)) {
    // Owner trying to buy their own listing → bounce back to the listing page
    redirect(`/marketplace/${listing.id}?error=cannot_buy_own`);
  }

  const isLoggedIn = Boolean(buyer);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
        {/* Page header */}
        <header className="mb-8 text-center sm:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary">
            <Sparkles className="h-3 w-3" />
            Checkout
          </div>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">Hoàn tất đơn hàng</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Xem lại nội dung, chọn phương thức thanh toán, đồng ý điều khoản và xác nhận.
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          {/* Left: summary (server) */}
          <CheckoutSummary listing={listing} />

          {/* Right: client form */}
          <CheckoutClientLazy listing={listing} isLoggedIn={isLoggedIn} />
        </div>

        {/* Privacy footnote */}
        <p className="mt-12 flex items-start justify-center gap-2 text-center text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
          PrompTesseract không lưu thông tin thẻ. Mọi thanh toán qua cổng được mã hóa TLS và
          token hóa; chúng tôi chỉ giữ license + lịch sử giao dịch.
        </p>
      </main>
      <LandingFooter />
    </>
  );
}

export const metadata = {
  title: 'Checkout · PrompTesseract',
  robots: { index: false, follow: false },
};

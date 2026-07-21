import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import nextDynamic from 'next/dynamic';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { dataGetConnectAccount, dataGetListing } from '@/lib/marketplace/queries';
import type { ListingInitialState } from '@/components/marketplace/NewListingForm';

const NewListingForm = nextDynamic(
  () => import('@/components/marketplace/NewListingForm').then((m) => m.NewListingForm),
  {
    loading: () => (
      <div className="space-y-4">
        <div className="h-10 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-24 animate-pulse rounded-lg bg-secondary/30" />
        <div className="h-64 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Chỉnh sửa listing · PrompTesseract Marketplace · PrompTesseract` };
}


export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditListingPage({ params }: PageProps) {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/seller/listings');

  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0) notFound();

  // Only the owner can edit — dataGetListing enforces that already when
  // it sees status = 'draft'/'unlisted' (returns null for non-owner).
  const listing = await dataGetListing(numericId, Number(user.id));
  if (!listing) notFound();
  if (listing.seller_id !== Number(user.id)) {
    // Should be redundant given dataGetListing's owner check, but
    // defense-in-depth.
    redirect('/seller/listings');
  }

  // Seller must still have an active Connect account to update listings.
  const account = await dataGetConnectAccount(Number(user.id));
  if (!account) {
    redirect('/seller/onboarding');
  }

  // The form's ListingInitialState narrows a couple of fields relative to
  // the wire-level MarketplaceListing (e.g. `status` excludes 'removed',
  // `category` is a fixed enum). Loosen here via a small cast — the form
  // itself falls back to a safe default if a value doesn't fit.
  const initial: ListingInitialState = {
    id: listing.id,
    title: listing.title,
    description: listing.description,
    promptBody: listing.prompt_body,
    category: listing.category as ListingInitialState['category'],
    tags: listing.tags,
    priceCents: listing.price_cents,
    currency: (listing.currency ?? 'usd') as 'usd' | 'vnd',
    previewLines: listing.preview_lines,
    status: listing.status === 'removed' ? 'unlisted' : listing.status,
  };

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <Link
          href="/seller/listings"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          ← Quay lại danh sách
        </Link>

        <h1 className="mt-3 text-3xl font-bold">Chỉnh sửa listing</h1>
        <p className="mt-2 text-muted-foreground">
          Sửa nội dung hoặc đổi trạng thái (lưu nháp / đăng công khai).
          Preview bên phải cập nhật realtime.
        </p>

        <div className="mt-8">
          <NewListingForm mode="edit" initial={initial} />
        </div>
      </main>
      <Footer />
    </>
  );
}

import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import {
  dataCreateListing,
  dataListPublishedListings,
  dataListSellerListings,
  dataGetConnectAccount,
  dataUpdateListing,
} from '@/lib/marketplace/queries';
import { isValidPrice } from '@/lib/marketplace/fee';

export const runtime = 'nodejs';

const CreateListingSchema = z.object({
  title: z.string().min(5).max(120),
  description: z.string().min(10).max(2000),
  promptBody: z.string().min(20).max(20_000),
  category: z.string().min(2).max(40),
  tags: z.array(z.string().min(1).max(40)).max(10).default([]),
  priceCents: z.number().int().positive(),
  currency: z.enum(['usd', 'vnd']).default('usd'),
  previewLines: z.number().int().min(1).max(20).default(5),
  status: z.enum(['draft', 'published']).default('draft'),
});

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const scope = url.searchParams.get('scope') ?? 'published';
  const category = url.searchParams.get('category') ?? undefined;
  const search = url.searchParams.get('q') ?? undefined;
  const sort = (url.searchParams.get('sort') ?? 'newest') as
    | 'newest'
    | 'popular'
    | 'price_asc'
    | 'price_desc';
  const limit = Math.min(Number(url.searchParams.get('limit') ?? 30), 100);
  const offset = Math.max(Number(url.searchParams.get('offset') ?? 0), 0);

  if (scope === 'mine') {
    const user = await dataGetUser();
    if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    const listings = await dataListSellerListings(Number(user.id));
    return NextResponse.json({ listings });
  }

  const listings = await dataListPublishedListings({
    category: category ?? undefined,
    search: search ?? undefined,
    sort,
    limit,
    offset,
  });
  return NextResponse.json({ listings });
}

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // Must have a Connect account with charges_enabled
  const account = await dataGetConnectAccount(Number(user.id));
  if (!account) {
    return NextResponse.json(
      { error: 'no_connect_account', message: 'Vui lòng hoàn tất onboarding Stripe trước.', upgradeUrl: '/seller/onboarding' },
      { status: 412 },
    );
  }
  if (!account.charges_enabled) {
    return NextResponse.json(
      { error: 'connect_pending', message: 'Stripe Connect chưa bật charges. Hoàn tất KYC.', upgradeUrl: '/seller/onboarding' },
      { status: 412 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = CreateListingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  }

  if (!isValidPrice(parsed.data.priceCents)) {
    return NextResponse.json(
      { error: 'invalid_price', message: 'Giá phải từ $1 đến $1000 (USD) hoặc tương đương.' },
      { status: 400 },
    );
  }

  // PII check — block emails / phones in prompt body
  if (/[\w.+-]+@[\w-]+\.[\w.-]+|\+?\d{3,}/.test(parsed.data.promptBody)) {
    return NextResponse.json(
      { error: 'pii_detected', message: 'Prompt body chứa email hoặc số điện thoại. Vui lòng xóa trước khi đăng bán.' },
      { status: 400 },
    );
  }

  try {
    const listing = await dataCreateListing({
      sellerId: Number(user.id),
      title: parsed.data.title,
      description: parsed.data.description,
      promptBody: parsed.data.promptBody,
      category: parsed.data.category,
      tags: parsed.data.tags,
      priceCents: parsed.data.priceCents,
      currency: parsed.data.currency,
      previewLines: parsed.data.previewLines,
    });
    // If seller opted to publish at creation time, flip the status.
    if (parsed.data.status === 'published' && listing.id) {
      await dataUpdateListing({
        id: listing.id,
        sellerId: Number(user.id),
        patch: { status: 'published' },
      });
    }
    return NextResponse.json({ listing });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Create listing failed';
    console.error('[marketplace/listings] create error:', err);
    return NextResponse.json({ error: 'create_failed', message: msg }, { status: 500 });
  }
}
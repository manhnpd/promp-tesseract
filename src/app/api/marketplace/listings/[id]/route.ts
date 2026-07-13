import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { dataGetListing, dataUpdateListing } from '@/lib/marketplace/queries';
import { isValidPrice } from '@/lib/marketplace/fee';

export const runtime = 'nodejs';

/**
 * PATCH /api/marketplace/listings/[id]
 * Update a listing owned by the current user. All fields are optional;
 * the schema rejects unknown keys so callers can't accidentally set
 * derived columns (`status_published_at`, etc).
 */
const PatchSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().min(10).max(2000),
    promptBody: z.string().trim().min(20).max(20_000),
    category: z.string().trim().min(2).max(40),
    tags: z.array(z.string().min(1).max(40)).max(10),
    priceCents: z.number().int().positive(),
    currency: z.enum(['usd', 'vnd']),
    previewLines: z.number().int().min(1).max(20),
    status: z.enum(['draft', 'published', 'unlisted']),
  })
  .partial()
  .strict();

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { id } = await ctx.params;
  const numeric = Number(id);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'validation',
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }
  const patch = parsed.data;

  // Verify the listing exists and belongs to the current user. Use
  // requesterId=current user so dataGetListing returns even non-published
  // rows owned by us.
  const existing = await dataGetListing(numeric, Number(user.id));
  if (!existing) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (existing.seller_id !== Number(user.id)) {
    return NextResponse.json(
      { error: 'forbidden', message: 'Bạn không phải chủ listing này.' },
      { status: 403 },
    );
  }

  if (patch.priceCents !== undefined && !isValidPrice(patch.priceCents)) {
    return NextResponse.json(
      { error: 'invalid_price', message: 'Giá phải nằm trong khoảng hợp lệ.' },
      { status: 400 },
    );
  }

  // Light PII check when promptBody changes
  if (
    patch.promptBody &&
    (/[\w.+-]+@[\w-]+\.[\w.-]+|\+?\d{9,}/.test(patch.promptBody))
  ) {
    return NextResponse.json(
      { error: 'pii_detected', message: 'Prompt body chứa email hoặc SĐT.' },
      { status: 400 },
    );
  }

  // Translate wire-format fields into the internal patch keys used by
  // dataUpdateListing (snake_case columns).
  const internal = {
    title: patch.title,
    description: patch.description,
    prompt_body: patch.promptBody,
    category: patch.category,
    tags: patch.tags,
    price_cents: patch.priceCents,
    preview_lines: patch.previewLines,
    status: patch.status,
  };

  try {
    const ok = await dataUpdateListing({
      id: numeric,
      sellerId: Number(user.id),
      patch: internal,
    });
    if (!ok) {
      return NextResponse.json(
        { error: 'update_failed', message: 'Không thể cập nhật listing.' },
        { status: 500 },
      );
    }
    const updated = await dataGetListing(numeric, Number(user.id));
    return NextResponse.json({ listing: updated });
  } catch (err) {
    console.error('[marketplace/listings PATCH] error', err);
    return NextResponse.json(
      {
        error: 'server_error',
        message: err instanceof Error ? err.message : 'unknown',
      },
      { status: 500 },
    );
  }
}

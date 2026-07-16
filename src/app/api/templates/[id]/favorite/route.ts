import { NextResponse, type NextRequest } from 'next/server';
import { dataGetUser } from '@/lib/data';
import {
  addFavorite,
  isFavorited,
  removeFavorite,
} from '@/lib/templates-analytics.server';

export const runtime = 'nodejs';

async function resolveUser() {
  const u = await dataGetUser();
  if (!u?.id) return null;
  const id = Number(u.id);
  if (!Number.isFinite(id)) return null;
  return id;
}

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  if (!id) return NextResponse.json({ error: 'invalid_id' }, { status: 400 });

  const userId = await resolveUser();
  if (!userId) {
    return NextResponse.json({ favorited: false });
  }

  try {
    const favorited = await isFavorited(userId, id);
    return NextResponse.json({ favorited });
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}

export async function POST(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  if (!id) return NextResponse.json({ error: 'invalid_id' }, { status: 400 });

  const userId = await resolveUser();
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    await addFavorite(userId, id);
    return NextResponse.json({ ok: true, favorited: true });
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  if (!id) return NextResponse.json({ error: 'invalid_id' }, { status: 400 });

  const userId = await resolveUser();
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    await removeFavorite(userId, id);
    return NextResponse.json({ ok: true, favorited: false });
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}
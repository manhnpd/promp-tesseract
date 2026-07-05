import { NextResponse, type NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { listAllPrompts, type AdminPromptRow } from '@/lib/admin-queries';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const url = new URL(req.url);
  const isPublicParam = url.searchParams.get('isPublic');
  const search = url.searchParams.get('search') ?? undefined;
  const limit = Math.min(500, Number(url.searchParams.get('limit') ?? '100'));

  try {
    const prompts = await listAllPrompts({
      isPublic:
        isPublicParam === 'true' ? true : isPublicParam === 'false' ? false : undefined,
      search,
      limit,
    });
    return NextResponse.json({
      prompts: prompts.map((p: AdminPromptRow) => ({
        id: p.id,
        userId: p.user_id,
        email: p.email,
        slug: p.slug,
        original: p.original,
        enhanced: p.enhanced,
        isPublic: p.is_public,
        viewCount: p.view_count,
        model: p.model,
        framework: p.framework,
        language: p.language,
        createdAt: p.created_at,
      })),
    });
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}

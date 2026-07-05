import { NextResponse, type NextRequest } from 'next/server';
import { PageActionSchema } from '@/lib/schemas';
import { dataGetPrompt, dataGetUser, dataUpdatePrompt } from '@/lib/data';

export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const numeric = !isNaN(Number(id)) ? Number(id) : id;

  const me = await dataGetUser();
  // First, try as owner if logged in (so they can read private prompts);
  // otherwise treat as anonymous (only public visible).
  const initialIsOwner = me != null;
  const prompt = await dataGetPrompt(numeric, initialIsOwner);
  if (!prompt) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const owner = me != null && me.id === String(prompt.user_id);

  if (!prompt.is_public && !owner) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  return NextResponse.json({
    prompt: {
      id: prompt.id,
      slug: prompt.slug,
      original: prompt.original,
      enhanced: prompt.enhanced,
      changes: prompt.changes,
      quality: prompt.quality,
      model: prompt.model,
      framework: prompt.framework,
      language: prompt.language,
      isPublic: prompt.is_public,
      viewCount: prompt.view_count + 1,
      createdAt: prompt.created_at,
    },
    isOwner: owner,
  });
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  const me = await dataGetUser();
  if (!me) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const { id } = await ctx.params;
  const numeric = !isNaN(Number(id)) ? Number(id) : id;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = PageActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  const result = await dataUpdatePrompt(numeric, me.id, parsed.data.action);
  return NextResponse.json(result);
}

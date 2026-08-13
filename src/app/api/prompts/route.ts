import { NextResponse, type NextRequest } from 'next/server';
import { SavePromptSchema } from '@/lib/schemas';
import { dataGetUser, dataListMyPrompts, dataListPublicPrompts, dataSavePrompt } from '@/lib/data';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const scope = url.searchParams.get('scope') ?? 'public';
  const limit = Math.min(100, Number(url.searchParams.get('limit') ?? '24'));

  if (scope === 'mine') {
    const user = await dataGetUser();
    // Authenticated-only scope — return 401 instead of an empty 200 list
    // so the frontend can distinguish "logged out" from "logged in but no
    // prompts yet" without inspecting a possibly-empty array.
    if (!user) {
      return NextResponse.json(
        { error: 'unauthorized', message: 'Login required to list your prompts.' },
        { status: 401 },
      );
    }
    const prompts = await dataListMyPrompts(user.id, limit);
    return NextResponse.json({ prompts: prompts.map(serialize) });
  }

  const prompts = await dataListPublicPrompts(limit);
  return NextResponse.json({ prompts: prompts.map(serialize) });
}

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập để lưu prompt.' },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = SavePromptSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: 'validation', message: first?.message ?? 'Invalid input', field: first?.path?.[0] },
      { status: 400 },
    );
  }

  try {
    const d = parsed.data;
    const result = await dataSavePrompt({
      userId: user.id,
      original: d.original,
      enhanced: d.enhanced,
      changes: d.changes,
      quality: d.quality,
      model: d.model,
      framework: d.framework,
      language: d.language,
      persona: d.persona ?? undefined,
      granularity: d.granularity ?? undefined,
      outputFormat: d.outputFormat ?? undefined,
      isPublic: d.isPublic ?? false,
    });

    // Optional tags + folder
    if (d.tags?.length || d.folder) {
      const { setPromptTags, createFolder } = await import('@/lib/repos/taxonomy');
      if (d.tags?.length) {
        await setPromptTags(Number(result.id), Number(user.id), d.tags);
      }
      if (d.folder) {
        const folder = await createFolder(Number(user.id), d.folder);
        const { moveToFolder } = await import('@/lib/repos/taxonomy');
        await moveToFolder(Number(result.id), Number(user.id), folder.id);
      }
    }
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'save_failed';
    return NextResponse.json({ error: 'save_failed', message: msg }, { status: 500 });
  }
}

function serialize(p: Awaited<ReturnType<typeof dataListPublicPrompts>>[number]) {
  return {
    id: p.id,
    slug: p.slug,
    original: p.original,
    enhanced: p.enhanced,
    changes: p.changes,
    quality: p.quality,
    model: p.model,
    framework: p.framework,
    language: p.language,
    persona: p.persona,
    granularity: p.granularity,
    outputFormat: p.output_format,
    isPublic: p.is_public,
    viewCount: p.view_count,
    createdAt: p.created_at,
  };
}

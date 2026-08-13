import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { toggleLike } from '@/lib/repos/community-queries';

export const runtime = 'nodejs';

const ToggleSchema = z.object({
  promptId: z.coerce.number().int().positive(),
});

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = ToggleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  try {
    const result = await toggleLike(parsed.data.promptId, Number(user.id));
    return NextResponse.json(result);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'prompt_not_found') {
      return NextResponse.json({ error: 'prompt_not_found' }, { status: 404 });
    }
    if (code === 'user_not_found') {
      return NextResponse.json({ error: 'user_not_found' }, { status: 401 });
    }
    return NextResponse.json(
      { error: 'failed' },
      { status: 500 },
    );
  }
}

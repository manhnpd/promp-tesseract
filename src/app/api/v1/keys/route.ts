import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { createApiKey, listApiKeys, revokeApiKey } from '@/lib/repos/api-keys';

export const runtime = 'nodejs';

const CreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export async function GET() {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const keys = await listApiKeys(Number(user.id));
    return NextResponse.json(
      { keys },
      {
        // Owner-scoped list — never share. `no-store` keeps the
        // browser from caching key material even briefly; `private`
        // blocks any shared cache from storing it on the user's behalf.
        headers: { 'Cache-Control': 'private, no-store' },
      },
    );
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const parsed = CreateSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }
  try {
    const result = await createApiKey(Number(user.id), parsed.data.name);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  const ok = await revokeApiKey(Number(user.id), id);
  return NextResponse.json({ ok });
}

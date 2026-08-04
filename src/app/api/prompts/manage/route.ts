import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import {
  duplicatePrompt,
  emptyTrash as emptyTrashFromTaxonomy,
  ensureTaxonomyTables,
  listDeletedPrompts,
  moveToFolder,
  permanentlyDeletePrompt,
  restorePrompt,
  setPromptTags,
  softDeletePrompt,
} from '@/lib/taxonomy';

export const runtime = 'nodejs';

const ActionSchema = z.object({
  action: z.enum([
    'soft_delete',
    'restore',
    'delete_permanent',
    'empty_trash',
    'duplicate',
    'set_tags',
    'move_folder',
  ]),
  promptId: z.coerce.number().int().positive().optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  folderId: z.coerce.number().int().positive().nullable().optional(),
});

export async function GET(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const url = new URL(req.url);
  const scope = url.searchParams.get('scope');
  if (scope === 'trash') {
    const items = await listDeletedPrompts(Number(user.id));
    return NextResponse.json({ items });
  }
  return NextResponse.json({ error: 'use_scope_trash' }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  await ensureTaxonomyTables();
  const uid = Number(user.id);
  const id = parsed.data.promptId;

  try {
    if (parsed.data.action === 'soft_delete') {
      if (!id) return NextResponse.json({ error: 'prompt_id_required' }, { status: 400 });
      const ok = await softDeletePrompt(id, uid);
      return NextResponse.json({ ok });
    }
    if (parsed.data.action === 'restore') {
      if (!id) return NextResponse.json({ error: 'prompt_id_required' }, { status: 400 });
      const ok = await restorePrompt(id, uid);
      return NextResponse.json({ ok });
    }
    if (parsed.data.action === 'delete_permanent') {
      if (!id) return NextResponse.json({ error: 'prompt_id_required' }, { status: 400 });
      const ok = await permanentlyDeletePrompt(id, uid);
      return NextResponse.json({ ok });
    }
    if (parsed.data.action === 'empty_trash') {
      // Phase A (1e.3): canonical home for emptyTrash moved to the
      // taxonomy repo. The dynamic import was a code-split trick to
      // avoid pulling the queries.ts bundle on this hot path — now
      // that queries.ts is a thin shim, the dynamic import is
      // unnecessary. Use the taxonomy import that's already at the
      // top of the file.
      const count = await emptyTrashFromTaxonomy(uid);
      return NextResponse.json({ ok: true, deleted: count });
    }
    if (parsed.data.action === 'duplicate') {
      if (!id) return NextResponse.json({ error: 'prompt_id_required' }, { status: 400 });
      const result = await duplicatePrompt(id, uid);
      return NextResponse.json({ ok: true, ...result });
    }
    if (parsed.data.action === 'set_tags') {
      if (!id) return NextResponse.json({ error: 'prompt_id_required' }, { status: 400 });
      await setPromptTags(id, uid, parsed.data.tags ?? []);
      return NextResponse.json({ ok: true });
    }
    if (parsed.data.action === 'move_folder') {
      if (!id) return NextResponse.json({ error: 'prompt_id_required' }, { status: 400 });
      await moveToFolder(id, uid, parsed.data.folderId ?? null);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: 'unknown_action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}

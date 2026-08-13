import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import { findTemplate } from '@/data/templates';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';

/**
 * Edit body schema — accepts a Partial<Template> payload. We allow
 * the editor to override any field except `id` (which is the URL
 * parameter). Validation is shallow on purpose: this endpoint is the
 * "save" button, the schema should match what the UI form sends.
 *
 * Real file persistence is not wired in this stage — the endpoint
 * returns the merged template for now so the admin UI can preview
 * the change. Wiring to writeback can land in a follow-up.
 */
const EditSchema = z
  .object({
    title: z.string().min(1).max(200).optional(),
    blurb: z.string().min(1).max(500).optional(),
    prompt: z.string().min(10).max(10_000).optional(),
    framework: z.enum(['costar', 'crispe', 'risen', 'ape']).nullable().optional(),
    tags: z.array(z.string()).max(20).optional(),
    difficulty: z.coerce.number().int().min(1).max(5).optional(),
    language: z.enum(['vi', 'en', 'both']).optional(),
    estimatedTokens: z.coerce.number().int().min(0).max(100_000).optional(),
    popularity: z.coerce.number().int().min(0).max(100).optional(),
    relatedTemplateIds: z.array(z.string()).max(20).optional(),
    lastUpdated: z.string().optional(),
  })
  .strict();

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { id } = await ctx.params;
  const t = findTemplate(id);
  if (!t) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ template: t, actor: { id: admin.id, email: admin.email } });
}

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { id } = await ctx.params;
  const existing = findTemplate(id);
  if (!existing) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = EditSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  // Merge but DO NOT persist yet — this endpoint is a preview/commit
  // shim for the next stage. The return shape is what would land in
  // src/data/templates.ts once the writeback is wired.
  const merged = { ...existing, ...parsed.data, id };

  try {
    await logAudit({
      actorId: Number(admin.id),
      actorEmail: admin.email,
      action: 'template.edit_preview',
      targetType: 'template',
      targetId: id,
      metadata: { changedKeys: Object.keys(parsed.data) },
      ip: req.headers.get('x-forwarded-for') ?? undefined,
    });
  } catch {
    /* audit is best-effort */
  }

  return NextResponse.json({ ok: true, template: merged });
}
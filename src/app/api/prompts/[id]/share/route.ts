import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, sql } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { getSqliteClient } from '@/lib/drizzle';
import { prompts, promptTeamShares } from '@/lib/drizzle/schema.sqlite';
import { canAdminPrompt, canManageTeam, getTeamMembership } from '@/lib/teams/acl';

export const runtime = 'nodejs';

const ShareSchema = z.object({
  teamId: z.number().int().positive(),
  permission: z.enum(['read', 'write', 'admin']),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const promptId = Number((await params).id);
  if (!Number.isFinite(promptId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // Only the prompt owner OR a team admin with explicit admin-share can share.
  const db = getSqliteClient();
  const promptRows = await db
    .select({ userId: prompts.userId })
    .from(prompts)
    .where(eq(prompts.id, promptId))
    .limit(1);
  if (promptRows.length === 0) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const prompt = promptRows[0];
  if (!(await canAdminPrompt(Number(user.id), prompt.userId, promptId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = ShareSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation', message: parsed.error.issues[0]?.message }, { status: 400 });
  }

  // Sharer must also be in the team (or owner of the prompt + the team)
  const inTeam = await getTeamMembership(parsed.data.teamId, Number(user.id));
  const isPromptOwner = Number(prompt.userId) === Number(user.id);
  if (!inTeam && !isPromptOwner) {
    return NextResponse.json({ error: 'not_in_team' }, { status: 403 });
  }
  if (inTeam && !(await canManageTeam(Number(user.id), parsed.data.teamId))) {
    return NextResponse.json({ error: 'forbidden_in_team' }, { status: 403 });
  }

  // Drizzle's onConflictDoUpdate mirrors the legacy
  // `INSERT ... ON CONFLICT(prompt_id, team_id) DO UPDATE SET ...`.
  await db
    .insert(promptTeamShares)
    .values({
      promptId,
      teamId: parsed.data.teamId,
      permission: parsed.data.permission,
      sharedBy: Number(user.id),
    })
    .onConflictDoUpdate({
      target: [promptTeamShares.promptId, promptTeamShares.teamId],
      set: {
        permission: sql`excluded.permission`,
        sharedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
      },
    });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const promptId = Number((await params).id);
  if (!Number.isFinite(promptId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }
  const teamId = Number(new URL(req.url).searchParams.get('teamId'));
  if (!Number.isFinite(teamId) || teamId <= 0) {
    return NextResponse.json({ error: 'team_id_required' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const db = getSqliteClient();
  const promptRows = await db
    .select({ userId: prompts.userId })
    .from(prompts)
    .where(eq(prompts.id, promptId))
    .limit(1);
  if (promptRows.length === 0) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const prompt = promptRows[0];
  if (!(await canAdminPrompt(Number(user.id), prompt.userId, promptId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  await db
    .delete(promptTeamShares)
    .where(
      and(eq(promptTeamShares.promptId, promptId), eq(promptTeamShares.teamId, teamId)),
    );
  return NextResponse.json({ ok: true });
}

import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { queryOne, queryRun } from '@/lib/db';
import { canAdminPrompt, canManageTeam, getTeamMembership } from '@/lib/teams/acl';

export const runtime = 'nodejs';

const ShareSchema = z.object({
  teamId: z.number().int().positive(),
  permission: z.enum(['read', 'write', 'admin']),
});

interface Params {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const promptId = Number((await params).id);
  if (!Number.isFinite(promptId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  // Only the prompt owner OR a team admin with explicit admin-share can share.
  const prompt = await queryOne<{ user_id: number }>(
    `SELECT user_id FROM prompts WHERE id = ?`,
    [promptId],
  );
  if (!prompt) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (!(await canAdminPrompt(Number(user.id), prompt.user_id, promptId))) {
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
  const isPromptOwner = Number(prompt.user_id) === Number(user.id);
  if (!inTeam && !isPromptOwner) {
    return NextResponse.json({ error: 'not_in_team' }, { status: 403 });
  }
  if (inTeam && !(await canManageTeam(Number(user.id), parsed.data.teamId))) {
    return NextResponse.json({ error: 'forbidden_in_team' }, { status: 403 });
  }

  await queryRun(
    `INSERT INTO prompt_team_shares (prompt_id, team_id, permission, shared_by) VALUES (?, ?, ?, ?)
     ON CONFLICT(prompt_id, team_id) DO UPDATE SET permission = excluded.permission, shared_at = datetime('now')`,
    [promptId, parsed.data.teamId, parsed.data.permission, Number(user.id)],
  );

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

  const prompt = await queryOne<{ user_id: number }>(
    `SELECT user_id FROM prompts WHERE id = ?`,
    [promptId],
  );
  if (!prompt) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (!(await canAdminPrompt(Number(user.id), prompt.user_id, promptId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  await queryRun(
    `DELETE FROM prompt_team_shares WHERE prompt_id = ? AND team_id = ?`,
    [promptId, teamId],
  );
  return NextResponse.json({ ok: true });
}
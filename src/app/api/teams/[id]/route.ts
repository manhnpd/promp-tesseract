import { NextResponse, type NextRequest } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { queryAll, queryOne } from '@/lib/db';
import { canManageTeam, getTeamMembership, type TeamRole } from '@/lib/teams/acl';

export const runtime = 'nodejs';

interface Params {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const teamId = Number((await params).id);
  if (!Number.isFinite(teamId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const membership = await getTeamMembership(teamId, Number(user.id));
  if (!membership) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const team = await queryOne<{
    id: number;
    name: string;
    slug: string;
    owner_id: number;
    plan: string;
    created_at: string;
  }>(`SELECT * FROM teams WHERE id = ?`, [teamId]);
  if (!team) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const members = await queryAll<{
    user_id: number;
    email: string;
    name: string | null;
    role: TeamRole;
    joined_at: string;
  }>(
    `SELECT m.user_id, u.email, u.name, m.role, m.joined_at
     FROM team_members m
     JOIN users u ON u.id = m.user_id
     WHERE m.team_id = ?
     ORDER BY m.joined_at ASC`,
    [teamId],
  );

  const invites = await queryAll<{
    id: string;
    email: string;
    role: TeamRole;
    expires_at: string;
    accepted_at: string | null;
  }>(
    `SELECT id, email, role, expires_at, accepted_at
     FROM team_invites
     WHERE team_id = ? AND accepted_at IS NULL AND expires_at > datetime('now')
     ORDER BY created_at DESC`,
    [teamId],
  );

  return NextResponse.json({ team, members, invites, yourRole: membership.role });
}
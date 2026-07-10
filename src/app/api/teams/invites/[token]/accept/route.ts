import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { queryOne, queryRun } from '@/lib/db';

export const runtime = 'nodejs';

const AcceptSchema = z.object({ token: z.string().min(10) });

interface Params {
  params: Promise<{ token: string }>;
}

/**
 * POST /api/teams/invites/[token]/accept — accept a pending invite.
 * Body: { token: string } — required even though it's in the URL,
 * so we can verify it via Zod and prevent accidental accepts.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = AcceptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  // Token in URL must match token in body (defense in depth)
  if (parsed.data.token !== (await params).token) {
    return NextResponse.json({ error: 'token_mismatch' }, { status: 400 });
  }

  const invite = await queryOne<{
    id: string;
    team_id: number;
    email: string;
    role: string;
    expires_at: string;
    accepted_at: string | null;
  }>(
    `SELECT * FROM team_invites WHERE token = ?`,
    [(await params).token],
  );
  if (!invite) return NextResponse.json({ error: 'invite_not_found' }, { status: 404 });
  if (invite.accepted_at) return NextResponse.json({ error: 'already_accepted' }, { status: 409 });
  if (new Date(invite.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: 'invite_expired' }, { status: 410 });
  }

  // Email must match the logged-in user's email
  if (invite.email.toLowerCase() !== user.email.toLowerCase()) {
    return NextResponse.json({ error: 'email_mismatch' }, { status: 403 });
  }

  // Insert member (or no-op if already)
  await queryRun(
    `INSERT OR IGNORE INTO team_members (team_id, user_id, role) VALUES (?, ?, ?)`,
    [invite.team_id, Number(user.id), invite.role],
  );

  // Mark invite accepted
  await queryRun(
    `UPDATE team_invites SET accepted_at = datetime('now') WHERE id = ?`,
    [invite.id],
  );

  return NextResponse.json({ ok: true, teamId: invite.team_id });
}

/** GET — read invite metadata (for the accept page). */
export async function GET(_req: NextRequest, { params }: Params) {
  const invite = await queryOne<{
    email: string;
    role: string;
    team_id: number;
    team_name: string;
    team_slug: string;
    inviter_email: string;
    inviter_name: string | null;
    expires_at: string;
    accepted_at: string | null;
  }>(
    `SELECT i.email, i.role, i.team_id, i.expires_at, i.accepted_at,
            t.name AS team_name, t.slug AS team_slug,
            u.email AS inviter_email, u.name AS inviter_name
     FROM team_invites i
     JOIN teams t ON t.id = i.team_id
     JOIN users u ON u.id = i.invited_by
     WHERE i.token = ?`,
    [(await params).token],
  );
  if (!invite) return NextResponse.json({ error: 'invite_not_found' }, { status: 404 });

  return NextResponse.json({
    email: invite.email,
    role: invite.role,
    teamName: invite.team_name,
    teamSlug: invite.team_slug,
    inviterName: invite.inviter_name ?? invite.inviter_email,
    expiresAt: invite.expires_at,
    accepted: !!invite.accepted_at,
  });
}
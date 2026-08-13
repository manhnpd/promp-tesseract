import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { getSqliteClient } from '@/lib/drizzle';
import { users, teams as teamsTable, teamInvites, teamMembers } from '@/lib/drizzle/schema.sqlite';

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

  const dbClient = getSqliteClient();
  const inviteRows = await dbClient.select().from(teamInvites).where(eq(teamInvites.token, (await params).token)).limit(1);
  const invite = inviteRows[0] as
    | {
        id: string;
        teamId: number;
        email: string;
        role: string;
        expiresAt: string;
        acceptedAt: string | null;
      }
    | undefined;
  if (!invite) return NextResponse.json({ error: 'invite_not_found' }, { status: 404 });
  if (invite.acceptedAt) return NextResponse.json({ error: 'already_accepted' }, { status: 409 });
  if (new Date(invite.expiresAt).getTime() < Date.now()) {
    return NextResponse.json({ error: 'invite_expired' }, { status: 410 });
  }

  // Email must match the logged-in user's email
  if (invite.email.toLowerCase() !== user.email.toLowerCase()) {
    return NextResponse.json({ error: 'email_mismatch' }, { status: 403 });
  }

  // Insert member (or no-op if already)
  await dbClient
    .insert(teamMembers)
    .values({ teamId: invite.teamId, userId: Number(user.id), role: invite.role as 'owner' | 'admin' | 'member' })
    .onConflictDoNothing();

  // Mark invite accepted
  await dbClient
    .update(teamInvites)
    .set({ acceptedAt: sql`datetime('now')` })
    .where(eq(teamInvites.id, invite.id));

  return NextResponse.json({ ok: true, teamId: invite.teamId });
}

/** GET — read invite metadata (for the accept page). */
export async function GET(_req: NextRequest, { params }: Params) {
  const dbClient = getSqliteClient();
  const inviteRows = await dbClient
    .select({
      email: teamInvites.email,
      role: teamInvites.role,
      teamId: teamInvites.teamId,
      teamName: teamsTable.name,
      teamSlug: teamsTable.slug,
      inviterEmail: users.email,
      inviterName: users.name,
      expiresAt: teamInvites.expiresAt,
      acceptedAt: teamInvites.acceptedAt,
    })
    .from(teamInvites)
    .innerJoin(teamsTable, eq(teamsTable.id, teamInvites.teamId))
    .innerJoin(users, eq(users.id, teamInvites.invitedBy))
    .where(eq(teamInvites.token, (await params).token))
    .limit(1);
  const invite = inviteRows[0] as
    | {
        email: string;
        role: string;
        teamId: number;
        teamName: string;
        teamSlug: string;
        inviterEmail: string;
        inviterName: string | null;
        expiresAt: string;
        acceptedAt: string | null;
      }
    | undefined;
  if (!invite) return NextResponse.json({ error: 'invite_not_found' }, { status: 404 });

  return NextResponse.json({
    email: invite.email,
    role: invite.role,
    teamName: invite.teamName,
    teamSlug: invite.teamSlug,
    inviterName: invite.inviterName ?? invite.inviterEmail,
    expiresAt: invite.expiresAt,
    accepted: !!invite.acceptedAt,
  });
}
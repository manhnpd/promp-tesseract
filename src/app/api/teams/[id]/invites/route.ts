import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { queryRun, queryOne } from '@/lib/db';
import { canManageTeam } from '@/lib/teams/acl';
import { sendEmail, teamInviteEmail } from '@/lib/email';
import { logAudit } from '@/lib/audit';

export const runtime = 'nodejs';

const InviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(['admin', 'member', 'viewer']).default('member'),
});

interface Params {
  params: Promise<{ id: string }>;
}

const INVITE_TTL_DAYS = 7;

function newToken(): string {
  // 256 bits of entropy as base64url
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const teamId = Number((await params).id);
  if (!Number.isFinite(teamId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  if (!(await canManageTeam(Number(user.id), teamId))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = InviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation', message: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const { email, role } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();

  // Prevent duplicate pending invites
  const existing = await queryOne<{ id: string }>(
    `SELECT id FROM team_invites WHERE team_id = ? AND email = ? AND accepted_at IS NULL`,
    [teamId, normalizedEmail],
  );
  if (existing) {
    return NextResponse.json({ error: 'already_invited' }, { status: 409 });
  }

  const token = newToken();
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86400_000).toISOString();

  const id = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

  await queryRun(
    `INSERT INTO team_invites (id, team_id, email, role, token, invited_by, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, teamId, normalizedEmail, role, token, Number(user.id), expiresAt],
  );

  // Send invite email (best-effort: log success/failure to audit, don't fail the request)
  const team = await queryOne<{ name: string; slug: string }>(
    `SELECT name, slug FROM teams WHERE id = ?`,
    [teamId],
  );
  if (team) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
    const inviteUrl = `${appUrl}/invite/${token}`;
    const tpl = teamInviteEmail({
      inviterName: user.name ?? user.email,
      inviterEmail: user.email,
      teamName: team.name,
      teamSlug: team.slug,
      role,
      inviteUrl,
      expiresInDays: INVITE_TTL_DAYS,
    });
    void sendEmail({ to: normalizedEmail, subject: tpl.subject, html: tpl.html, text: tpl.text })
      .then((result) => {
        // Log success/failure to audit (fire-and-forget)
        return logAudit({
          actorId: Number(user.id),
          actorEmail: user.email,
          action: 'team_invite_email_sent',
          targetType: 'system',
          targetId: String(teamId),
          metadata: {
            invite_id: id,
            invitee_email: normalizedEmail,
            role,
            via: result.via,
            sent: result.sent,
          },
        });
      })
      .catch((err) => {
        console.error('[invite] email failed:', err);
        return logAudit({
          actorId: Number(user.id),
          actorEmail: user.email,
          action: 'team_invite_email_failed',
          targetType: 'system',
          targetId: String(teamId),
          metadata: { invite_id: id, invitee_email: normalizedEmail, error: err instanceof Error ? err.message : String(err) },
        });
      });
  }

  return NextResponse.json({ id, email: normalizedEmail, role, expiresAt, token });
}
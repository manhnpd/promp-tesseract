import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { queryRun, queryOne } from '@/lib/db';
import { canManageTeam } from '@/lib/teams/acl';
import { sendEmail } from '@/lib/email';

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

  // Send invite email (fire-and-forget)
  const team = await queryOne<{ name: string; slug: string }>(
    `SELECT name, slug FROM teams WHERE id = ?`,
    [teamId],
  );
  if (team) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
    const inviteUrl = `${appUrl}/invite/${token}`;
    void sendEmail({
      to: normalizedEmail,
      subject: `[Prompt Optimizer] ${user.name ?? user.email} mời bạn vào team "${team.name}"`,
      html: inviteEmailHtml({ inviterName: user.name ?? user.email, teamName: team.name, inviteUrl, role }),
      text: `${user.name ?? user.email} mời bạn vào team "${team.name}" (${role}). Click để chấp nhận: ${inviteUrl}`,
    }).catch((err) => console.error('[invite] email failed:', err));
  }

  return NextResponse.json({ id, email: normalizedEmail, role, expiresAt });
}

function inviteEmailHtml({ inviterName, teamName, inviteUrl, role }: { inviterName: string; teamName: string; inviteUrl: string; role: string }) {
  return `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#7c3aed;">Lời mời vào team</h1>
    <p><strong>${inviterName}</strong> mời bạn tham gia team <strong>${teamName}</strong> trên Prompt Optimizer với vai trò <strong>${role}</strong>.</p>
    <p>Vai trò ${role} cho phép bạn ${role === 'admin' ? 'quản lý thành viên và chia sẻ prompt.' : role === 'member' ? 'tạo và chỉnh sửa prompt trong team.' : 'xem prompt chia sẻ trong team.'}</p>
    <p><a href="${inviteUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Chấp nhận lời mời</a></p>
    <p style="color:#666;font-size:12px;">Link hết hạn sau ${INVITE_TTL_DAYS} ngày. Nếu không phải bạn, có thể bỏ qua.</p>
  </div>`;
}
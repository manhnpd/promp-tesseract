import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { teamInviteEmail, isResendConfigured } from '@/lib/email';

/**
 * POST /api/dev/email-preview
 *
 * Dev-only: returns the rendered email template for inspection without
 * actually sending. Used to verify the team invite email content without
 * needing a Resend API key configured.
 *
 * Body: { teamName, role, inviterName, inviterEmail, teamSlug, inviteUrl, expiresInDays }
 * Returns: { subject, text, html, resendConfigured }
 */
export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!(await isAdminUser(user))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    teamName?: string;
    teamSlug?: string;
    role?: 'admin' | 'member' | 'viewer';
    inviterName?: string;
    inviterEmail?: string;
    inviteUrl?: string;
    expiresInDays?: number;
  };

  const parsed = z
    .object({
      teamName: z.string().min(1),
      teamSlug: z.string().min(1),
      role: z.enum(['admin', 'member', 'viewer']),
      inviterName: z.string().min(1),
      inviterEmail: z.string().email(),
      inviteUrl: z.string().url(),
      expiresInDays: z.number().int().min(1).max(30).default(7),
    })
    .safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const tpl = teamInviteEmail(parsed.data);
  return NextResponse.json({
    subject: tpl.subject,
    text: tpl.text,
    html: tpl.html,
    resendConfigured: isResendConfigured(),
    // Helpful for debugging without leaking secrets:
    suggestedResendEnvVarName: 'RESEND_API_KEY',
  });
}

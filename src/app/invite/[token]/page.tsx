import { redirect } from 'next/navigation';
import Link from 'next/link';
import { eq } from 'drizzle-orm';
import { Mail } from 'lucide-react';
import { getSqliteClient } from '@/lib/drizzle';
import { users, teams, teamInvites } from '@/lib/drizzle/schema.sqlite';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
import { AcceptInviteFormLazy } from '@/components/teamsLazy/AcceptInviteFormLazy';
import { RelativeTime } from '@/components/ui/RelativeTime';

export const dynamic = 'force-dynamic';
import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Lời mời team · PrompTesseract · PrompTesseract` };
}


interface Params {
  params: Promise<{ token: string }>;
}

export default async function InvitePage({ params }: Params) {
  const user = await dataGetUser();
  if (!user) {
    redirect(`/login?next=/invite/${(await params).token}`);
  }

  const dbClient = getSqliteClient();
  const inviteRows = await dbClient
    .select({
      email: teamInvites.email,
      role: teamInvites.role,
      expiresAt: teamInvites.expiresAt,
      acceptedAt: teamInvites.acceptedAt,
      teamName: teams.name,
      teamSlug: teams.slug,
      inviterEmail: users.email,
      inviterName: users.name,
    })
    .from(teamInvites)
    .innerJoin(teams, eq(teams.id, teamInvites.teamId))
    .innerJoin(users, eq(users.id, teamInvites.invitedBy))
    .where(eq(teamInvites.token, (await params).token))
    .limit(1);
  const invite = inviteRows[0] as
    | {
        email: string;
        role: string;
        expiresAt: string;
        acceptedAt: string | null;
        teamName: string;
        teamSlug: string;
        inviterEmail: string;
        inviterName: string | null;
      }
    | undefined;

  if (!invite) {
    return (
      <>
        <Header />
        <main className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">Lời mời không tồn tại</h1>
          <p className="mt-2 text-muted-foreground">Có thể link đã bị thu hồi hoặc đã dùng.</p>
          <Link href="/teams" className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground">
            Về Teams
          </Link>
        </main>
        <LandingFooter />
      </>
    );
  }

  const expired = new Date(invite.expiresAt).getTime() < Date.now();
  const alreadyAccepted = !!invite.acceptedAt;
  const emailMismatch = invite.email.toLowerCase() !== user.email.toLowerCase();

  return (
    <>
      <Header />
      <main className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-border bg-card/60 p-8 text-center shadow-sm">
          <Mail className="mx-auto h-12 w-12 text-primary" />
          <h1 className="mt-4 text-2xl font-bold">Bạn được mời vào team</h1>
          <p className="mt-2 text-lg font-semibold text-primary">{invite.teamName}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {invite.inviterName ?? invite.inviterEmail} m�i bạn tham gia với vai trò <strong>{invite.role}</strong>
          </p>

          {alreadyAccepted ? (
            <div className="mt-6 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
              Lời mời đã được chấp nhận. Bạn có thể vào team ngay.
            </div>
          ) : expired ? (
            <div className="mt-6 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">
              Lời mời đã hết hạn. Nhờ {invite.inviterName ?? invite.inviterEmail} gửi lại.
            </div>
          ) : emailMismatch ? (
            <div className="mt-6 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
              Lời mời này dành cho <strong>{invite.email}</strong>. Bạn đang đăng nhập với email khác. Đăng xuất và đăng nhập lại bằng đúng email.
            </div>
          ) : (
            <AcceptInviteFormLazy token={(await params).token} teamId={invite.teamSlug} teamName={invite.teamName} />
          )}

          <p className="mt-4 text-xs text-muted-foreground">
            Hết hạn <RelativeTime from={invite.expiresAt} />
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          <Link href="/teams" className="hover:text-foreground">← Quay lại Teams</Link>
        </p>
      </main>
      <LandingFooter />
    </>
  );
}
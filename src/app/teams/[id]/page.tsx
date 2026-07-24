import { redirect, notFound } from 'next/navigation';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import Link from 'next/link';
import { ArrowLeft, Users, Mail, Clock, Settings as SettingsIcon } from 'lucide-react';
import { MemberActionsMenuLazy } from '@/components/teamsLazy/MemberActionsMenuLazy';
import { CancelInviteButtonLazy } from '@/components/teamsLazy/CancelInviteButtonLazy';
import { ActivityFeedLazy } from '@/components/teamsLazy/ActivityFeedLazy';
import { listTeamActivity } from '@/lib/teams/activity';
import { ensureVnpaySchema } from "@/lib/db";
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
import { queryAll, queryOne } from '@/lib/db';
import { getTeamMembership, type TeamRole } from '@/lib/teams/acl';
import { InviteDialogLazy } from '@/components/teamsLazy/InviteDialogLazy';
import { RelativeTime } from '@/components/ui/RelativeTime';

export const dynamic = 'force-dynamic';

interface Params {
  params: Promise<{ id: string }>;
}

export default async function TeamDetailPage({ params }: Params) {
  const teamId = Number((await params).id);
  if (!Number.isFinite(teamId)) notFound();

  const user = await dataGetUser();
  if (!user) redirect(`/login?next=/teams/${teamId}`);

  const membership = await getTeamMembership(teamId, Number(user.id));
  if (!membership) redirect('/teams');

  const team = await queryOne<{
    id: number;
    name: string;
    slug: string;
    owner_id: number;
    plan: string;
    created_at: string;
  }>(`SELECT * FROM teams WHERE id = ?`, [teamId]);
  if (!team) notFound();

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
    created_at: string;
  }>(
    `SELECT id, email, role, expires_at, created_at
     FROM team_invites
     WHERE team_id = ? AND accepted_at IS NULL AND expires_at > datetime('now')
     ORDER BY created_at DESC`,
    [teamId],
  );

  const sharedPrompts = await queryAll<{
    prompt_id: number;
    permission: string;
    shared_at: string;
    enhanced: string;
    original: string;
  }>(
    `SELECT s.prompt_id, s.permission, s.shared_at, p.enhanced, p.original
     FROM prompt_team_shares s
     JOIN prompts p ON p.id = s.prompt_id
     WHERE s.team_id = ?
     ORDER BY s.shared_at DESC`,
    [teamId],
  );

  // Ensure comment columns (updated_at, deleted_at) exist for DBs that
  // pre-date the comment edit/delete feature. Idempotent — safe every request.
  await ensureVnpaySchema();
  const activity = await listTeamActivity(teamId, 50);

  const canManage = membership.role === 'owner' || membership.role === 'admin';

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <Link href="/teams" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" />
          Tất cả teams
        </Link>

        <header className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold">
              <Users className="h-7 w-7 text-primary" />
              {team.name}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              /{team.slug} · {members.length} thành viên · Plan: {team.plan}
            </p>
          </div>
          <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
            {membership.role}
          </span>
          {canManage ? (
            <Link
              href={`/teams/${teamId}/settings`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium hover:bg-secondary"
            >
              <SettingsIcon className="h-3.5 w-3.5" />
              Cài đặt
            </Link>
          ) : null}
        </header>

        {/* Members */}
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-muted-foreground">Thành viên ({members.length})</h2>
            {canManage ? <InviteDialogLazy teamId={teamId} /> : null}
          </div>
          <ul className="divide-y divide-border/60 rounded-2xl border border-border bg-card/60">
            {members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{m.name ?? m.email}</div>
                  <div className="truncate text-xs text-muted-foreground">{m.email}</div>
                </div>
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  <RelativeTime from={m.joined_at} />
                </span>
                <MemberActionsMenuLazy
                  teamId={teamId}
                  userId={m.user_id}
                  userName={m.name}
                  currentRole={m.role}
                  canManage={canManage}
                  isSelf={Number(m.user_id) === Number(user.id)}
                  isOwner={membership.role === 'owner'}
                />
              </li>
            ))}
          </ul>
        </section>

        {/* Pending invites */}
        {canManage && invites.length > 0 ? (
          <section className="mt-8">
            <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Lời mời đang chờ ({invites.length})</h2>
            <ul className="divide-y divide-border/60 rounded-2xl border border-border bg-card/60">
              {invites.map((inv) => (
                <li key={inv.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{inv.email}</span>
                  </div>
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    {inv.role}
                  </span>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    <Clock className="mr-1 inline h-3 w-3" />
                    hết hạn <RelativeTime from={inv.expires_at} />
                  </span>
                  <CancelInviteButtonLazy teamId={teamId} inviteId={inv.id} email={inv.email} />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Shared prompts */}
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">
            Prompt được chia sẻ ({sharedPrompts.length})
          </h2>
          {sharedPrompts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/30 p-8 text-center text-sm text-muted-foreground">
              Chưa có prompt nào được chia sẻ với team này.
            </div>
          ) : (
            <ul className="divide-y divide-border/60 rounded-2xl border border-border bg-card/60">
              {sharedPrompts.map((p) => (
                <li key={p.prompt_id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <Link href={`/dashboard`} className="min-w-0 flex-1">
                    <div className="line-clamp-1 text-sm font-medium hover:text-primary">
                      {p.enhanced}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Shared <RelativeTime from={p.shared_at} />
                    </div>
                  </Link>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    {p.permission}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Activity feed */}
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Hoạt động gần đây</h2>
          <ActivityFeedLazy events={activity} />
        </section>
      </main>
      <LandingFooter />
    </>
  );
}

import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { and, asc, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { ArrowLeft, Users, Mail, Clock, Settings as SettingsIcon, Crown, Shield } from 'lucide-react';
import { MemberActionsMenuLazy } from '@/components/teamsLazy/MemberActionsMenuLazy';
import { CancelInviteButtonLazy } from '@/components/teamsLazy/CancelInviteButtonLazy';
import { ActivityFeedLazy } from '@/components/teamsLazy/ActivityFeedLazy';
import { listTeamActivity } from '@/lib/teams/activity';
import { getSqliteClient } from '@/lib/drizzle';
import {
  users,
  teams as teamsTable,
  teamMembers,
  teamInvites,
  prompts as promptsTable,
  promptTeamShares,
} from '@/lib/drizzle/schema.sqlite';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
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

  const dbClient = getSqliteClient();
  const teamRows = await dbClient.select().from(teamsTable).where(eq(teamsTable.id, teamId)).limit(1);
  const team = teamRows[0] as
    | { id: number; name: string; slug: string; ownerId: number; plan: string; createdAt: string | null }
    | undefined;
  if (!team) notFound();

  const memberRows = await dbClient
    .select({
      userId: teamMembers.userId,
      email: users.email,
      name: users.name,
      role: teamMembers.role,
      joinedAt: teamMembers.joinedAt,
    })
    .from(teamMembers)
    .innerJoin(users, eq(users.id, teamMembers.userId))
    .where(eq(teamMembers.teamId, teamId))
    .orderBy(asc(teamMembers.joinedAt));
  const members = memberRows.map((m) => ({
    user_id: m.userId,
    email: m.email,
    name: m.name,
    role: m.role as TeamRole,
    joined_at: m.joinedAt ?? '',
  }));

  const inviteRows = await dbClient
    .select({
      id: teamInvites.id,
      email: teamInvites.email,
      role: teamInvites.role,
      expiresAt: teamInvites.expiresAt,
      createdAt: teamInvites.createdAt,
    })
    .from(teamInvites)
    .where(
      and(
        eq(teamInvites.teamId, teamId),
        isNull(teamInvites.acceptedAt),
        gt(teamInvites.expiresAt, sql`datetime('now')`),
      ),
    )
    .orderBy(desc(teamInvites.createdAt));
  const invites = inviteRows.map((i) => ({
    id: String(i.id),
    email: i.email,
    role: i.role as TeamRole,
    expires_at: i.expiresAt,
    created_at: i.createdAt ?? '',
  }));

  const sharedRows = await dbClient
    .select({
      promptId: promptTeamShares.promptId,
      permission: promptTeamShares.permission,
      sharedAt: promptTeamShares.sharedAt,
      enhanced: promptsTable.enhanced,
      original: promptsTable.original,
    })
    .from(promptTeamShares)
    .innerJoin(promptsTable, eq(promptsTable.id, promptTeamShares.promptId))
    .where(eq(promptTeamShares.teamId, teamId))
    .orderBy(desc(promptTeamShares.sharedAt));
  const sharedPrompts = sharedRows.map((s) => ({
    prompt_id: s.promptId,
    permission: s.permission,
    shared_at: s.sharedAt ?? '',
    enhanced: s.enhanced,
    original: s.original,
  }));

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
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{m.name ?? m.email}</span>
                    {/* Phase D (D1): role badge — surfaces ACL state at a
                        glance so the current user can see who has what
                        authority without opening the action menu. */}
                    <RoleBadge role={m.role} />
                    {Number(m.user_id) === Number(user.id) ? (
                      <span className="rounded-full bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                        Bạn
                      </span>
                    ) : null}
                  </div>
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

/**
 * Phase D (D1): role badge — small visual indicator of a team member's
 * authority level so users can see at a glance who has what power
 * without opening the per-row action menu.
 *
 *   owner  → amber, crown icon (full control, can transfer + delete)
 *   admin  → violet, shield icon (can manage members + invites)
 *   member → neutral (can read + write)
 *   viewer → muted (read-only)
 */
function RoleBadge({ role }: { role: string }) {
  switch (role) {
    case 'owner':
      return (
        <span
          className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300"
          title="Owner — toàn quyền quản lý team"
          aria-label="Owner"
        >
          <Crown className="h-3 w-3" />
          Owner
        </span>
      );
    case 'admin':
      return (
        <span
          className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300"
          title="Admin — quản lý thành viên, lời mời, prompts"
          aria-label="Admin"
        >
          <Shield className="h-3 w-3" />
          Admin
        </span>
      );
    case 'member':
      return (
        <span
          className="inline-flex items-center rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
          title="Member — đọc + viết"
          aria-label="Member"
        >
          Member
        </span>
      );
    case 'viewer':
      return (
        <span
          className="inline-flex items-center rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
          title="Viewer — chỉ đọc"
          aria-label="Viewer"
        >
          Viewer
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {role}
        </span>
      );
  }
}

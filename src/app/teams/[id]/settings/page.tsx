import { redirect, notFound } from 'next/navigation';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import Link from 'next/link';
import nextDynamic from 'next/dynamic';
import { dataGetUser } from '@/lib/data';
import { queryAll, queryOne } from '@/lib/db';
import { isTeamOwner, canManageTeam, getTeamMembership } from '@/lib/teams/acl';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { ArrowLeft } from 'lucide-react';

// TeamSettingsForm is 265 lines with member-management actions. Lazy-
// load so the team chrome + members table shell render immediately.
// (Page also declares `export const dynamic = 'force-dynamic'`, so use
// the `nextDynamic` alias to avoid the local/global clash.)
const TeamSettingsForm = nextDynamic(
  () => import('@/components/teams/TeamSettingsForm').then((m) => m.TeamSettingsForm),
  {
    loading: () => (
      <div className="space-y-3">
        <div className="h-10 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-32 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

export const dynamic = 'force-dynamic';

export default async function TeamSettingsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await params;
  const teamId = Number(rawId);
  if (!Number.isFinite(teamId)) notFound();

  const user = await dataGetUser();
  if (!user) redirect(`/login?next=/teams/${teamId}/settings`);

  const membership = await getTeamMembership(teamId, Number(user.id));
  if (!membership) redirect('/teams');

  const canEdit = await canManageTeam(Number(user.id), teamId);
  const isOwner = await isTeamOwner(Number(user.id), teamId);

  const team = await queryOne<{
    id: number;
    name: string;
    slug: string;
    owner_id: number;
  }>(`SELECT id, name, slug, owner_id FROM teams WHERE id = ?`, [teamId]);
  if (!team) notFound();

  const members = await queryAll<{ user_id: number; email: string; name: string | null; role: string }>(
    `SELECT m.user_id, u.email, u.name, m.role
       FROM team_members m
       JOIN users u ON u.id = m.user_id
      WHERE m.team_id = ?
      ORDER BY m.role ASC, u.email ASC`,
    [teamId],
  );

  return (
    <>
      <Header />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <Link
          href={`/teams/${teamId}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại {team.name}
        </Link>

        <h1 className="mt-4 text-2xl font-bold">Cài đặt team</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Quản lý thông tin team, chuyển quyền sở hữu, rời team.
        </p>

        <div className="mt-6">
          <TeamSettingsForm
            teamId={teamId}
            currentName={team.name}
            currentSlug={team.slug}
            ownerId={team.owner_id}
            members={members.map((m) => ({
              userId: m.user_id,
              email: m.email,
              name: m.name,
              role: m.role,
            }))}
            canEdit={canEdit}
            isOwner={isOwner}
            isCurrentUserOwner={team.owner_id === Number(user.id)}
          />
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
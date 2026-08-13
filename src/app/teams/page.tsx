import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Users } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
import { sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { CreateTeamFormLazy } from '@/components/teamsLazy/CreateTeamFormLazy';
import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `${serverT('team.title', locale)} · PrompTesseract`,
    description: serverT('team.metaDescription', locale),
  };
}

export const dynamic = 'force-dynamic';

export default async function TeamsPage() {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/teams');
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);

  // Phase A (1f): teams + team_members query migrated to Drizzle
  // raw SQL. The legacy query joined both tables + a correlated
  // count; the Drizzle version uses a LEFT JOIN with a subquery
  // equivalent.
  const userIdN = Number(user.id);
  const db = getSqliteClient();
  const rows = await db.run(sql`
    SELECT t.id, t.name, t.slug, t.plan, m.role,
           (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) AS member_count,
           t.created_at
      FROM teams t
      JOIN team_members m ON m.team_id = t.id
     WHERE m.user_id = ${userIdN}
     ORDER BY m.joined_at DESC
  `).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const teamRows = (rows.rows ?? []) as Array<{
    id: number; name: string; slug: string; plan: string; role: string;
    member_count: number; created_at: string;
  }>;
  const teams = teamRows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    slug: String(r.slug),
    plan: String(r.plan),
    role: String(r.role),
    member_count: Number(r.member_count),
    created_at: String(r.created_at),
  }));

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold sm:text-4xl">
              <Users className="h-7 w-7 text-primary" />
              {t('team.title')}
            </h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              {t('team.subtitle')}
            </p>
          </div>
        </div>

        <section className="mt-8">
          <CreateTeamFormLazy />
        </section>

        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">
            {t('team.yourTeams')} ({teams.length})
          </h2>
          {teams.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center">
              <p className="text-muted-foreground">{t('team.empty')}</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {teams.map((t) => (
                <Link
                  key={t.id}
                  href={`/teams/${t.id}`}
                  className="group rounded-2xl border border-border bg-card/60 p-4 transition hover:border-primary/40 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold group-hover:text-primary">{t.name}</h3>
                      <p className="text-xs text-muted-foreground">/{t.slug}</p>
                    </div>
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-primary">
                      {t.role}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                    <span>👥 {t.member_count} thành viên</span>
                    <span>·</span>
                    <span>Plan: {t.plan}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
      <LandingFooter />
    </>
  );
}
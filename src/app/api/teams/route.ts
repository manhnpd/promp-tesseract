import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { desc, eq, sql } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { getSqliteClient } from '@/lib/drizzle';
import {
  users,
  teams as teamsTable,
  teamMembers,
} from '@/lib/drizzle/schema.sqlite';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';

const CreateTeamSchema = z.object({
  name: z.string().min(1).max(80),
  // slug is optional — when omitted, we auto-derive it from `name`.
  // Keeps the client simple and ensures a single source of truth for
  // the slug format.
  slug: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9-]+$/, 'chỉ chữ thường, số, dấu -')
    .optional(),
});

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export async function GET() {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const dbClient = getSqliteClient();
  try {
    // Subquery: per-team member count.
    const memberCountSubquery = dbClient
      .select({
        teamId: teamMembers.teamId,
        cnt: sql<number>`COUNT(*)`.as('cnt'),
      })
      .from(teamMembers)
      .groupBy(teamMembers.teamId)
      .as('mc');

    const rows = await dbClient
      .select({
        id: teamsTable.id,
        name: teamsTable.name,
        slug: teamsTable.slug,
        plan: teamsTable.plan,
        role: teamMembers.role,
        member_count: sql<number>`COALESCE(${memberCountSubquery.cnt}, 0)`.as('member_count'),
        created_at: teamsTable.createdAt,
      })
      .from(teamsTable)
      .innerJoin(teamMembers, eq(teamMembers.teamId, teamsTable.id))
      .leftJoin(memberCountSubquery, eq(memberCountSubquery.teamId, teamsTable.id))
      .where(eq(teamMembers.userId, Number(user.id)))
      .orderBy(desc(teamMembers.joinedAt));
    return NextResponse.json({ teams: rows });
  } catch {
    return NextResponse.json({ teams: [] });
  }
}

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = CreateTeamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  }

  const { name } = parsed.data;
  const baseSlug = parsed.data.slug || slugify(name);
  let slug = baseSlug;
  let suffix = 2;
  const dbClient = getSqliteClient();
  while (true) {
    const existsRows = await dbClient
      .select({ id: teamsTable.id })
      .from(teamsTable)
      .where(eq(teamsTable.slug, slug))
      .limit(1);
    if (existsRows.length === 0) break;
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
    if (suffix > 100) {
      return NextResponse.json(
        { error: 'slug_unavailable', message: 'Không tìm được slug trống, thử tên khác.' },
        { status: 409 },
      );
    }
  }

  const inserted = await dbClient
    .insert(teamsTable)
    .values({ name, slug, ownerId: Number(user.id), plan: 'team' })
    .returning({ id: teamsTable.id });
  const teamId = inserted[0]?.id;
  if (!teamId) {
    return NextResponse.json({ error: 'insert_failed' }, { status: 500 });
  }
  await dbClient
    .insert(teamMembers)
    .values({ teamId, userId: Number(user.id), role: 'owner' });

  await logAudit({
    actorId: Number(user.id),
    actorEmail: user.email,
    action: 'team_created',
    targetType: 'system',
    targetId: String(teamId),
    metadata: { name, slug },
  }).catch(() => {/* noop */});

  return NextResponse.json({ id: teamId, name, slug });
}
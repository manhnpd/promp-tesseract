import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { queryAll, queryOne, queryRun } from '@/lib/db';
import { logAudit } from '@/lib/repos/audit';
import { ensureBillingSchema } from '@/lib/subscriptions';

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
  await ensureBillingSchema();
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const rows = await queryAll<{
    id: number;
    name: string;
    slug: string;
    plan: string;
    role: string;
    member_count: number;
    created_at: string;
  }>(
    `SELECT t.id, t.name, t.slug, t.plan, m.role,
            (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) AS member_count,
            t.created_at
     FROM teams t
     JOIN team_members m ON m.team_id = t.id
     WHERE m.user_id = ?
     ORDER BY m.joined_at DESC`,
    [Number(user.id)],
  ).catch(() => []);

  return NextResponse.json({ teams: rows });
}

export async function POST(req: NextRequest) {
  await ensureBillingSchema();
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
  while (await queryOne<{ id: number }>(`SELECT id FROM teams WHERE slug = ?`, [slug])) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
    if (suffix > 100) {
      return NextResponse.json(
        { error: 'slug_unavailable', message: 'Không tìm được slug trống, thử tên khác.' },
        { status: 409 },
      );
    }
  }

  const result = await queryRun(
    `INSERT INTO teams (name, slug, owner_id, plan) VALUES (?, ?, ?, 'team')`,
    [name, slug, Number(user.id)],
  );
  const teamId = Number(result.lastInsertRowid);
  await queryRun(
    `INSERT INTO team_members (team_id, user_id, role) VALUES (?, ?, 'owner')`,
    [teamId, Number(user.id)],
  );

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
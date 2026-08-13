/**
 * Team activity feed repository — Phase A (sub-task #1e.9).
 *
 * Drizzle port of the legacy `src/lib/teams/activity.ts` UNION ALL
 * query. Public API preserved 1:1.
 */
import { desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import {
  promptComments, promptTeamShares, teamMembers, users, prompts,
} from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

export type TeamEventKind =
  | 'member_joined'
  | 'comment_added'
  | 'prompt_shared'
  | 'prompt_unshared';

export interface TeamEvent {
  id: string;
  kind: TeamEventKind;
  actor_id: number;
  actor_name: string | null;
  actor_email: string;
  at_ms: number;
  data: {
    prompt_id?: number;
    prompt_title?: string;
    comment_id?: number;
    comment_body?: string;
    new_role?: string;
  };
}

export async function listTeamActivity(teamId: number, limit = 50): Promise<TeamEvent[]> {
  try {
    const db = getSqliteClient();
    // Pre-fetch the team's shared prompt IDs so we can build a typed
    // membership-conditional query for comments. The legacy code used
    // a nested IN clause; we pre-resolve to keep the Drizzle builder
    // clean.
    const sharedPromptIds = await db
      .select({ id: promptTeamShares.promptId })
      .from(promptTeamShares)
      .where(eq(promptTeamShares.teamId, teamId));
    const sharedIds = sharedPromptIds.map((r) => r.id);

    // Union of the 4 event sources. We do 4 parallel queries (Drizzle's
    // UNION ALL is verbose in the typed builder; the 4 queries are
    // each small + indexed).
    const commentsQuery = sharedIds.length > 0
      ? db
          .select({
            kind: sql<'comment_added'>`'comment_added'`.as('kind'),
            actorId: promptComments.userId,
            actorName: users.name,
            actorEmail: users.email,
            atIso: promptComments.createdAt,
            promptId: promptComments.promptId,
            commentId: promptComments.id,
            commentBody: promptComments.body,
          })
          .from(promptComments)
          .innerJoin(users, eq(users.id, promptComments.userId))
          .where(
            sql`${promptComments.deletedAt} IS NULL AND ${promptComments.promptId} IN ${sharedIds}`,
          )
      : Promise.resolve([] as never[]);

    const [comments, shares, unshares, members] = await Promise.all([
      commentsQuery,
      db
        .select({
          kind: sql<'prompt_shared'>`'prompt_shared'`.as('kind'),
          actorId: promptTeamShares.sharedBy,
          actorName: users.name,
          actorEmail: users.email,
          atIso: promptTeamShares.sharedAt,
          promptId: promptTeamShares.promptId,
          permission: promptTeamShares.permission,
        })
        .from(promptTeamShares)
        .innerJoin(users, eq(users.id, promptTeamShares.sharedBy))
        .where(eq(promptTeamShares.teamId, teamId)),
      db
        .select({
          kind: sql<'prompt_unshared'>`'prompt_unshared'`.as('kind'),
          actorId: promptTeamShares.sharedBy,
          actorName: users.name,
          actorEmail: users.email,
          atIso: promptTeamShares.sharedAt,
          promptId: promptTeamShares.promptId,
        })
        .from(promptTeamShares)
        .innerJoin(users, eq(users.id, promptTeamShares.sharedBy))
        .where(
          sql`${promptTeamShares.teamId} = ${teamId} AND ${promptTeamShares.permission} = 'removed'`,
        ),
      db
        .select({
          kind: sql<'member_joined'>`'member_joined'`.as('kind'),
          actorId: teamMembers.userId,
          actorName: users.name,
          actorEmail: users.email,
          atIso: teamMembers.joinedAt,
          newRole: teamMembers.role,
        })
        .from(teamMembers)
        .innerJoin(users, eq(users.id, teamMembers.userId))
        .where(eq(teamMembers.teamId, teamId)),
    ]);

    // Build the unified timeline, sorted DESC, capped at `limit`.
    type RawEvent = {
      kind: TeamEventKind;
      actorId: number;
      actorName: string | null;
      actorEmail: string;
      atIso: string | null;
      data: TeamEvent['data'];
    };
    const all: RawEvent[] = [
      ...comments.map((r) => ({
        kind: 'comment_added' as const,
        actorId: Number(r.actorId),
        actorName: r.actorName,
        actorEmail: r.actorEmail ?? '',
        atIso: r.atIso,
        data: { prompt_id: r.promptId ?? undefined, comment_id: r.commentId ?? undefined, comment_body: r.commentBody ?? undefined },
      })),
      ...shares.map((r) => ({
        kind: 'prompt_shared' as const,
        actorId: Number(r.actorId),
        actorName: r.actorName,
        actorEmail: r.actorEmail ?? '',
        atIso: r.atIso,
        data: { prompt_id: r.promptId ?? undefined, permission: r.permission },
      })),
      ...unshares.map((r) => ({
        kind: 'prompt_unshared' as const,
        actorId: Number(r.actorId),
        actorName: r.actorName,
        actorEmail: r.actorEmail ?? '',
        atIso: r.atIso,
        data: { prompt_id: r.promptId ?? undefined },
      })),
      ...members.map((r) => ({
        kind: 'member_joined' as const,
        actorId: Number(r.actorId),
        actorName: r.actorName,
        actorEmail: r.actorEmail ?? '',
        atIso: r.atIso,
        data: { new_role: r.newRole },
      })),
    ];
    all.sort((a, b) => (b.atIso ?? '').localeCompare(a.atIso ?? ''));
    const limited = all.slice(0, limit);

    // Enrich prompt_id events with prompt title (one extra query).
    const promptIds = Array.from(
      new Set(
        limited
          .map((e) => e.data.prompt_id)
          .filter((id): id is number => typeof id === 'number'),
      ),
    );
    const titles = new Map<number, string>();
    if (promptIds.length > 0) {
      const titleRows = await db
        .select({ id: prompts.id, enhanced: prompts.enhanced })
        .from(prompts)
        .where(inArray(prompts.id, promptIds));
      for (const r of titleRows) {
        titles.set(r.id, r.enhanced.split('\n')[0].slice(0, 60));
      }
    }

    return limited.map((e) => {
      const data: TeamEvent['data'] = { ...e.data };
      if (data.prompt_id && titles.has(data.prompt_id)) {
        data.prompt_title = titles.get(data.prompt_id);
      }
      return {
        id: `${e.kind}-${e.atIso}-${e.actorId}-${data.comment_id ?? data.prompt_id ?? ''}`,
        kind: e.kind,
        actor_id: e.actorId,
        actor_name: e.actorName,
        actor_email: e.actorEmail,
        at_ms: e.atIso ? new Date(e.atIso + 'Z').getTime() : 0,
        data,
      };
    });
  } catch (err) {
    throw asRepoError(err);
  }
}

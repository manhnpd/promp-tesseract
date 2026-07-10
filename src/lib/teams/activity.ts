/**
 * Team activity feed queries.
 *
 * Built from existing tables (prompt_team_shares + prompt_comments) — no
 * separate activity table needed. Each row is a timeline event tagged with
 * the actor (who did it), the action, and a human-readable label.
 */

import { queryAll } from '@/lib/db';

export type TeamEventKind =
  | 'member_joined'
  | 'comment_added'
  | 'prompt_shared'
  | 'prompt_unshared';

export interface TeamEvent {
  id: string; // synthetic: e.g. "comment-42" or "share-7-3"
  kind: TeamEventKind;
  actor_id: number;
  actor_name: string | null;
  actor_email: string;
  /** ms since epoch — pre-sorted DESC by SQL */
  at_ms: number;
  /** Free-form data for rendering (prompt title, comment body, etc.) */
  data: {
    prompt_id?: number;
    prompt_title?: string;
    comment_id?: number;
    comment_body?: string;
    /** For 'member_joined' */
    new_role?: string;
  };
}

export async function listTeamActivity(teamId: number, limit = 50): Promise<TeamEvent[]> {
  // UNION ALL of the 3 event sources, normalized to a common shape.
  const rows = await queryAll<{
    kind: TeamEventKind;
    actor_id: number;
    actor_name: string | null;
    actor_email: string;
    at_iso: string;
    data_json: string;
  }>(
    `SELECT * FROM (
      SELECT 'comment_added' AS kind,
             c.user_id AS actor_id,
             u.name AS actor_name,
             u.email AS actor_email,
             c.created_at AS at_iso,
             json_object('comment_id', c.id, 'comment_body', c.body, 'prompt_id', c.prompt_id) AS data_json
        FROM prompt_comments c
        JOIN users u ON u.id = c.user_id
       WHERE c.deleted_at IS NULL
         AND c.prompt_id IN (
           SELECT prompt_id FROM prompt_team_shares WHERE team_id = ?
         )
      UNION ALL
      SELECT 'prompt_shared' AS kind,
             s.shared_by AS actor_id,
             u.name AS actor_name,
             u.email AS actor_email,
             s.shared_at AS at_iso,
             json_object('prompt_id', s.prompt_id, 'permission', s.permission) AS data_json
        FROM prompt_team_shares s
        JOIN users u ON u.id = s.shared_by
       WHERE s.team_id = ?
      UNION ALL
      SELECT 'prompt_unshared' AS kind,
             s.shared_by AS actor_id,
             u.name AS actor_name,
             u.email AS actor_email,
             s.shared_at AS at_iso,
             json_object('prompt_id', s.prompt_id) AS data_json
        FROM prompt_team_shares s
        JOIN users u ON u.id = s.shared_by
       WHERE s.team_id = ? AND s.permission = 'removed'
      UNION ALL
      SELECT 'member_joined' AS kind,
             m.user_id AS actor_id,
             u.name AS actor_name,
             u.email AS actor_email,
             m.joined_at AS at_iso,
             json_object('new_role', m.role) AS data_json
        FROM team_members m
        JOIN users u ON u.id = m.user_id
       WHERE m.team_id = ?
    ) ORDER BY at_iso DESC LIMIT ?`,
    [teamId, teamId, teamId, teamId, limit],
  );

  // Enrich prompt_id events with prompt title (one extra query — fine for a
  // paginated activity feed that renders at most 50 events).
  const promptIds = Array.from(
    new Set(
      rows
        .map((r) => {
          try {
            const d = JSON.parse(r.data_json) as { prompt_id?: number };
            return d.prompt_id;
          } catch {
            return undefined;
          }
        })
        .filter((id): id is number => typeof id === 'number'),
    ),
  );
  const titles = new Map<number, string>();
  if (promptIds.length) {
    const placeholders = promptIds.map(() => '?').join(',');
    const titleRows = await queryAll<{ id: number; enhanced: string }>(
      `SELECT id, enhanced FROM prompts WHERE id IN (${placeholders})`,
      promptIds,
    );
    for (const r of titleRows) {
      const firstLine = r.enhanced.split('\n')[0].slice(0, 60);
      titles.set(r.id, firstLine);
    }
  }

  return rows.map((r) => {
    const data: TeamEvent['data'] = (() => {
      try {
        return JSON.parse(r.data_json);
      } catch {
        return {};
      }
    })();
    if (data.prompt_id && titles.has(data.prompt_id)) {
      data.prompt_title = titles.get(data.prompt_id);
    }
    return {
      id: `${r.kind}-${r.at_iso}-${r.actor_id}-${data.comment_id ?? data.prompt_id ?? ''}`,
      kind: r.kind,
      actor_id: r.actor_id,
      actor_name: r.actor_name,
      actor_email: r.actor_email,
      at_ms: new Date(r.at_iso + 'Z').getTime(),
      data,
    };
  });
}

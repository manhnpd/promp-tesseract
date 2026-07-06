/**
 * Tags + Folders schema and queries.
 */

import { db, queryAll, queryOne, queryRun } from '@/lib/db';

export async function ensureTaxonomyTables() {
  await db.ready();
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      slug TEXT NOT NULL,
      name TEXT NOT NULL,
      color TEXT DEFAULT 'gray',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE (user_id, slug)
    )
  `);
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS prompt_tags (
      prompt_id INTEGER NOT NULL,
      tag_id INTEGER NOT NULL,
      PRIMARY KEY (prompt_id, tag_id),
      FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE CASCADE,
      FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
    )
  `);
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      color TEXT DEFAULT 'gray',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE (user_id, slug)
    )
  `);
  // Add folder_id column to prompts (idempotent)
  try {
    await db.queryRun('ALTER TABLE prompts ADD COLUMN folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL');
  } catch {
    /* already exists */
  }
  try {
    await db.queryRun('ALTER TABLE prompts ADD COLUMN deleted_at TEXT');
  } catch {
    /* already exists */
  }
  try {
    await db.queryRun('ALTER TABLE prompts ADD COLUMN duplicated_from INTEGER REFERENCES prompts(id) ON DELETE SET NULL');
  } catch {
    /* already exists */
  }
}

export interface Tag {
  id: number;
  user_id: number;
  slug: string;
  name: string;
  color: string;
  count?: number;
}

export interface Folder {
  id: number;
  user_id: number;
  name: string;
  slug: string;
  color: string;
  count?: number;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'item'
  );
}

export async function createTag(userId: number, name: string, color = 'gray'): Promise<Tag> {
  await ensureTaxonomyTables();
  const slug = slugify(name);
  const existing = await queryOne<Tag>(
    'SELECT id, user_id, slug, name, color FROM tags WHERE user_id = ? AND slug = ?',
    [userId, slug],
  );
  if (existing) return existing;
  const r = await queryRun(
    'INSERT INTO tags (user_id, slug, name, color) VALUES (?, ?, ?, ?)',
    [userId, slug, name, color],
  );
  return { id: Number(r.lastInsertRowid), user_id: userId, slug, name, color };
}

export async function listTags(userId: number): Promise<Tag[]> {
  await ensureTaxonomyTables();
  return (await queryAll<Tag>(
    `SELECT t.id, t.user_id, t.slug, t.name, t.color, COUNT(pt.prompt_id) as count
     FROM tags t LEFT JOIN prompt_tags pt ON pt.tag_id = t.id
     WHERE t.user_id = ? GROUP BY t.id ORDER BY count DESC, t.name`,
    [userId],
  )) as Tag[];
}

export async function setPromptTags(promptId: number, userId: number, tagNames: string[]) {
  await ensureTaxonomyTables();
  // Verify prompt ownership first
  const p = await queryOne<{ user_id: number }>(
    'SELECT user_id FROM prompts WHERE id = ?',
    [promptId],
  );
  if (!p || p.user_id !== userId) throw new Error('forbidden');
  // Remove old
  await queryRun('DELETE FROM prompt_tags WHERE prompt_id = ?', [promptId]);
  // Insert new
  for (const name of tagNames) {
    const tag = await createTag(userId, name);
    await queryRun(
      'INSERT OR IGNORE INTO prompt_tags (prompt_id, tag_id) VALUES (?, ?)',
      [promptId, tag.id],
    );
  }
}

export async function getPromptTags(promptId: number): Promise<Tag[]> {
  await ensureTaxonomyTables();
  return (await queryAll<Tag>(
    `SELECT t.id, t.user_id, t.slug, t.name, t.color
     FROM tags t JOIN prompt_tags pt ON pt.tag_id = t.id
     WHERE pt.prompt_id = ? ORDER BY t.name`,
    [promptId],
  )) as Tag[];
}

/**
 * Bulk-load tags for a list of prompt IDs. Returns a Map<promptId, Tag[]>
 * with empty arrays for prompts that have no tags. One query for the whole batch.
 */
export async function getPromptTagsBulk(promptIds: number[]): Promise<Map<number, Tag[]>> {
  const map = new Map<number, Tag[]>();
  if (promptIds.length === 0) return map;
  await ensureTaxonomyTables();

  // libsql: build placeholders dynamically. Safe — we control the array shape.
  const placeholders = promptIds.map(() => '?').join(',');
  const rows = await queryAll<Tag & { prompt_id: number }>(
    `SELECT pt.prompt_id as prompt_id, t.id, t.user_id, t.slug, t.name, t.color
     FROM tags t JOIN prompt_tags pt ON pt.tag_id = t.id
     WHERE pt.prompt_id IN (${placeholders})
     ORDER BY t.name`,
    promptIds,
  );

  for (const id of promptIds) map.set(id, []);
  for (const row of rows) {
    const list = map.get(row.prompt_id);
    if (list) {
      list.push({
        id: row.id,
        user_id: row.user_id,
        slug: row.slug,
        name: row.name,
        color: row.color,
      });
    }
  }
  return map;
}

export async function createFolder(userId: number, name: string, color = 'gray'): Promise<Folder> {
  await ensureTaxonomyTables();
  const slug = slugify(name);
  const existing = await queryOne<Folder>(
    'SELECT id, user_id, slug, name, color FROM folders WHERE user_id = ? AND slug = ?',
    [userId, slug],
  );
  if (existing) return existing;
  const r = await queryRun(
    'INSERT INTO folders (user_id, slug, name, color) VALUES (?, ?, ?, ?)',
    [userId, slug, name, color],
  );
  return { id: Number(r.lastInsertRowid), user_id: userId, slug, name, color };
}

export async function listFolders(userId: number): Promise<Folder[]> {
  await ensureTaxonomyTables();
  return (await queryAll<Folder>(
    `SELECT f.id, f.user_id, f.slug, f.name, f.color, COUNT(p.id) as count
     FROM folders f LEFT JOIN prompts p ON p.folder_id = f.id AND p.deleted_at IS NULL
     WHERE f.user_id = ? GROUP BY f.id ORDER BY count DESC, f.name`,
    [userId],
  )) as Folder[];
}

export async function softDeletePrompt(id: number, userId: number): Promise<boolean> {
  await ensureTaxonomyTables();
  const r = await queryRun(
    'UPDATE prompts SET deleted_at = datetime(\'now\') WHERE id = ? AND user_id = ?',
    [id, userId],
  );
  return r.changes > 0;
}

export async function listDeletedPrompts(userId: number) {
  await ensureTaxonomyTables();
  return await queryAll(
    `SELECT * FROM prompts WHERE user_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 100`,
    [userId],
  );
}

export async function emptyTrash(userId: number): Promise<number> {
  await ensureTaxonomyTables();
  const r = await queryRun(
    'DELETE FROM prompts WHERE user_id = ? AND deleted_at IS NOT NULL',
    [userId],
  );
  return r.changes;
}

export async function restorePrompt(id: number, userId: number): Promise<boolean> {
  await ensureTaxonomyTables();
  const r = await queryRun(
    'UPDATE prompts SET deleted_at = NULL WHERE id = ? AND user_id = ?',
    [id, userId],
  );
  return r.changes > 0;
}

export async function permanentlyDeletePrompt(id: number, userId: number): Promise<boolean> {
  await ensureTaxonomyTables();
  const r = await queryRun(
    'DELETE FROM prompts WHERE id = ? AND user_id = ?',
    [id, userId],
  );
  return r.changes > 0;
}

export async function moveToFolder(
  promptId: number,
  userId: number,
  folderId: number | null,
): Promise<boolean> {
  await ensureTaxonomyTables();
  const r = await queryRun(
    'UPDATE prompts SET folder_id = ? WHERE id = ? AND user_id = ?',
    [folderId, promptId, userId],
  );
  return r.changes > 0;
}

export async function duplicatePrompt(
  sourceId: number,
  userId: number,
): Promise<{ id: number; slug: string }> {
  await ensureTaxonomyTables();
  const src = await queryOne<{
    id: number;
    original: string;
    enhanced: string;
    changes: string;
    quality: string;
    model: string;
    framework: string;
    language: string;
    persona: string | null;
    granularity: string | null;
    output_format: string | null;
    is_public: number;
    folder_id: number | null;
  }>(
    `SELECT id, original, enhanced, changes, quality, model, framework, language, persona, granularity, output_format, is_public, folder_id
     FROM prompts WHERE id = ? AND user_id = ?`,
    [sourceId, userId],
  );
  if (!src) throw new Error('Không tìm thấy prompt');

  const slugBase = slugify(src.enhanced.slice(0, 40));
  let slug = `${slugBase}-copy`;
  let n = 1;
  while (await queryOne('SELECT 1 FROM prompts WHERE slug = ?', [slug])) {
    n += 1;
    slug = `${slugBase}-copy-${n}`;
  }
  const r = await queryRun(
    `INSERT INTO prompts (user_id, slug, original, enhanced, changes, quality, model, framework, language, persona, granularity, output_format, is_public, folder_id, duplicated_from)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      userId,
      slug,
      src.original,
      src.enhanced,
      src.changes,
      src.quality,
      src.model,
      src.framework,
      src.language,
      src.persona,
      src.granularity,
      src.output_format,
      src.folder_id,
      sourceId,
    ],
  );
  return { id: Number(r.lastInsertRowid), slug };
}

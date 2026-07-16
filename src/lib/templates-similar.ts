/**
 * Similar-templates resolution. The detail page wants up to N templates
 * that go well with the current one.
 *
 * Strategy:
 * 1. If `Template.relatedTemplateIds` has entries, use those (manual
 *    curation wins over algorithmic fallback).
 * 2. Otherwise, fall back to same-sub-category templates sorted by
 *    `popularity` desc (so the best of the bucket shows first).
 * 3. If no sub-category, fall back to same-category templates by
 *    popularity.
 *
 * Pure-data — no DB calls. The caller (server component) passes the
 * full TEMPLATES array.
 */
import { TEMPLATES, type Template } from '@/data/templates';

export function getSimilar(templateId: string, limit = 4): Template[] {
  const self = TEMPLATES.find((t) => t.id === templateId);
  if (!self) return [];

  // 1. Explicit relatedTemplateIds (manual curation).
  const explicit = (self.relatedTemplateIds ?? [])
    .map((id) => TEMPLATES.find((t) => t.id === id))
    .filter((t): t is Template => t !== undefined && t.id !== templateId);

  if (explicit.length >= limit) return explicit.slice(0, limit);

  // 2. Same sub-category, popularity desc.
  const sameSub = self.subCategory
    ? TEMPLATES.filter(
        (t) => t.id !== templateId && t.subCategory === self.subCategory,
      ).sort((a, b) => b.popularity - a.popularity)
    : [];

  // 3. Same parent category, popularity desc.
  const sameCat = TEMPLATES.filter(
    (t) => t.id !== templateId && t.category === self.category && t.subCategory !== self.subCategory,
  ).sort((a, b) => b.popularity - a.popularity);

  const merged: Template[] = [...explicit];
  const seen = new Set(merged.map((t) => t.id));
  seen.add(templateId);
  for (const t of [...sameSub, ...sameCat]) {
    if (seen.has(t.id)) continue;
    merged.push(t);
    seen.add(t.id);
    if (merged.length >= limit) break;
  }
  return merged.slice(0, limit);
}
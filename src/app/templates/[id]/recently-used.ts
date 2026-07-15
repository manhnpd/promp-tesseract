/**
 * localStorage helpers for the "Recently used templates" list.
 *
 * Shared between the templates detail page (where we record usage) and
 * the templates browser (where we read + render the list). Lives next
 * to /templates/[id] so the writer + reader are colocated.
 *
 * Storage key is namespaced to avoid clashing with other PrompTesseract
 * localStorage keys (see PR #10 — "pt_" prefix).
 */
import type { Template } from '@/data/templates';

const KEY = 'pt_recently_used_templates_v1';
const MAX = 5;

function read(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    return [];
  }
}

function write(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids.slice(0, MAX)));
  } catch {
    /* quota or disabled — fail silent */
  }
}

/**
 * Push a template id to the front of the recents list, deduping and
 * capping at `MAX`. Newest-first.
 */
export function addRecentlyUsed(id: string): void {
  const current = read().filter((x) => x !== id);
  write([id, ...current].slice(0, MAX));
}

export function getRecentlyUsedIds(): string[] {
  return read();
}

export function clearRecentlyUsed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}

export type { Template };

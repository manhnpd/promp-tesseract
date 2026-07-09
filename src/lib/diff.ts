/**
 * Thin wrapper over the `diff` library to centralize options and add helpers
 * we reuse across Magic Refine, AI Assistant tool results, and Command Palette
 * preview. Keeps call sites short and lets us swap libraries later.
 */

import { diffWords, type Change } from 'diff';

export type { Change };

export interface DiffStats {
  added: number;
  removed: number;
  unchanged: number;
}

export function diffText(original: string, enhanced: string): Change[] {
  return diffWords(original ?? '', enhanced ?? '');
}

export function diffStats(changes: Change[]): DiffStats {
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (const c of changes) {
    // Count words; value is a string of words + whitespace.
    const words = c.value.trim() ? c.value.trim().split(/\s+/).length : 0;
    if (c.added) added += words;
    else if (c.removed) removed += words;
    else unchanged += words;
  }
  return { added, removed, unchanged };
}
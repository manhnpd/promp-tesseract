/**
 * Thin wrapper over the `diff` library to centralize options and add helpers
 * we reuse across Magic Refine, AI Assistant tool results, and Command Palette
 * preview. Keeps call sites short and lets us swap libraries later.
 */

import { diffWords, type Change } from 'diff';

export type { Change };

export function diffText(original: string, enhanced: string): Change[] {
  return diffWords(original ?? '', enhanced ?? '');
}
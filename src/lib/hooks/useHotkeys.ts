'use client';

/**
 * useHotkeys — small keyboard shortcut hook.
 *
 * Usage:
 *   useHotkeys([
 *     { key: 'Enter', cmd: true, handler: () => submit() },
 *     { key: 'k', cmd: true, handler: () => setPaletteOpen(true) },
 *     { key: 'Escape', handler: () => close() },
 *   ]);
 *
 * Notes:
 * - macOS uses meta (Cmd); Windows/Linux uses ctrl. Set `cmd: true` to accept either.
 * - Skips when typing in input/textarea/contenteditable unless explicitly opted in.
 */

import { useEffect } from 'react';

export interface HotkeyEntry {
  /** Key name as in event.key (e.g. 'Enter', 'Escape', 'k', '/', '?') */
  key: string;
  /** Accept Cmd (macOS) or Ctrl (Win/Linux). Default false. */
  cmd?: boolean;
  /** Require Shift. Default false. */
  shift?: boolean;
  /** Require Alt/Option. Default false. */
  alt?: boolean;
  /** Fires even when an input/textarea/contenteditable is focused. Default false. */
  allowInInputs?: boolean;
  /** The action to run when the combination matches. */
  handler: (_e: KeyboardEvent) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export function useHotkeys(entries: HotkeyEntry[]): void {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      for (const entry of entries) {
        // Key match (case-insensitive)
        if (entry.key.toLowerCase() !== e.key.toLowerCase()) continue;

        // Modifier match
        const wantCmd = !!entry.cmd;
        const haveCmd = e.metaKey || e.ctrlKey;
        if (wantCmd !== haveCmd) continue;
        if (!!entry.shift !== e.shiftKey) continue;
        if (!!entry.alt !== e.altKey) continue;

        // Skip if user is typing and entry doesn't allow it
        if (!entry.allowInInputs && isEditableTarget(e.target)) continue;

        e.preventDefault();
        entry.handler(e);
        return;
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entries]);
}
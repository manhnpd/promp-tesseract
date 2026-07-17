'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { Modal } from '@/components/ui/Modal';
import { useHotkeys } from '@/lib/hooks/useHotkeys';

const OPEN_EVENT = 'po:shortcuts:open';

interface Binding {
  keys: string[];
  description: string;
  /** 'global' = any route. 'editor' = when enhance form is focused. */
  scope: 'global' | 'editor';
}

const BINDINGS: Binding[] = [
  { keys: ['⌘', 'K'], description: 'Mở Command Palette', scope: 'global' },
  { keys: ['?'], description: 'Mở danh sách phím tắt này', scope: 'global' },
  { keys: ['Esc'], description: 'Đóng modal / palette', scope: 'global' },
  { keys: ['⌘', 'Enter'], description: 'Chạy Enhance', scope: 'editor' },
];

export function openShortcutsHelp() {
  const { t } = useT();
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, handler);
    return () => window.removeEventListener(OPEN_EVENT, handler);
  }, []);

  // ? key opens (only outside inputs)
  useHotkeys([
    {
      key: '?',
      shift: true,
      handler: () => setOpen(true),
    },
  ]);

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Phím tắt" size="md">
      <div className="space-y-4">
        {(['global', 'editor'] as const).map((scope) => {
          const items = BINDINGS.filter((b) => b.scope === scope);
          if (items.length === 0) return null;
          return (
            <section key={scope}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {scope === 'global' ? 'Toàn cục' : 'Trong editor'}
              </h3>
              <ul className="mt-2 divide-y divide-border/60 rounded-lg border border-border/60 bg-secondary/30">
                {items.map((b, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="text-foreground/90">{b.description}</span>
                    <span className="flex items-center gap-1">
                      {b.keys.map((k, j) => (
                        <span key={j} className="inline-flex items-center gap-1">
                          <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[11px]">
                            {k}
                          </kbd>
                          {j < b.keys.length - 1 ? (
                            <span className="text-muted-foreground">+</span>
                          ) : null}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <p className="text-xs text-muted-foreground">
          Tip: Bấm <kbd className="rounded border border-border bg-card px-1 font-mono">?</kbd>{' '}
          bất kỳ lúc nào để mở lại bảng này.
        </p>
      </div>
    </Modal>
  );
}
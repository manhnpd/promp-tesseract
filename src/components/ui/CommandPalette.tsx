'use client';

import { useEffect, useState, useMemo } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import {
  Sparkles,
  BookOpen,
  Image as ImageIcon,
  Layers,
  Settings,
  CreditCard,
  Moon,
  Copy,
  HelpCircle,
  ArrowRight,
  Search,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useHotkeys } from '@/lib/hooks/useHotkeys';
import { cn } from '@/lib/utils';

interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Navigate' | 'Create' | 'Theme' | 'Account';
  keywords?: string[];
  run: () => void | Promise<void>;
}

const PALETTE_OPEN_EVENT = 'po:palette:open';

export function openCommandPalette() {
  const { t } = useT();
  window.dispatchEvent(new CustomEvent(PALETTE_OPEN_EVENT));
}

export function CommandPalette() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  // Open on custom event (e.g. from button click anywhere)
  useEffect(() => {
    const handler = () => {
      setQ('');
      setActiveIdx(0);
      setOpen(true);
    };
    window.addEventListener(PALETTE_OPEN_EVENT, handler);
    return () => window.removeEventListener(PALETTE_OPEN_EVENT, handler);
  }, []);

  // Cmd/Ctrl+K opens
  useHotkeys([
    {
      key: 'k',
      cmd: true,
      handler: () => {
        setQ('');
        setActiveIdx(0);
        setOpen(true);
      },
    },
  ]);

  function close() {
    setOpen(false);
    setQ('');
    setActiveIdx(0);
  }

  // Toggle theme helper (uses .dark class on <html> like ThemeToggle)
  function toggleTheme(): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const isDark = root.classList.contains('dark');
    if (isDark) {
      root.classList.remove('dark');
      try { localStorage.setItem('theme', 'light'); } catch { /* noop */ }
    } else {
      root.classList.add('dark');
      try { localStorage.setItem('theme', 'dark'); } catch { /* noop */ }
    }
  }

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Đã copy link');
    } catch {
      toast.error('Không thể copy link');
    }
  }

  const commands: Command[] = useMemo(
    () => [
      // Navigate
      { id: 'go-home', label: 'Về trang chủ', hint: 'Enhance prompt', icon: Sparkles, group: 'Navigate', keywords: ['home', 'enhance'], run: () => router.push('/') },
      { id: 'go-templates', label: 'Mở Templates', hint: '50+ prompt mẫu', icon: BookOpen, group: 'Navigate', run: () => router.push('/templates') },
      { id: 'go-gallery', label: 'Mở Gallery', hint: 'Prompt công khai', icon: Layers, group: 'Navigate', run: () => router.push('/gallery') },
      { id: 'go-dashboard', label: 'Mở Dashboard', hint: 'Prompt của tôi', icon: ImageIcon, group: 'Navigate', run: () => router.push('/dashboard') },
      { id: 'go-pricing', label: 'Mở Pricing', hint: 'Nâng cấp Pro / Team', icon: CreditCard, group: 'Navigate', run: () => router.push('/pricing') },
      { id: 'go-settings', label: 'Mở Cài đặt', hint: 'Tài khoản, API keys', icon: Settings, group: 'Navigate', run: () => router.push('/settings') },
      // Account
      { id: 'copy-link', label: 'Copy link trang này', icon: Copy, group: 'Account', keywords: ['share', 'url'], run: copyShareLink },
      // Theme
      { id: 'toggle-theme', label: 'Toggle dark / light mode', icon: Moon, group: 'Theme', keywords: ['dark', 'light'], run: toggleTheme },
      // Help
      { id: 'show-shortcuts', label: 'Xem phím tắt', hint: '?', icon: HelpCircle, group: 'Theme', keywords: ['shortcuts', 'help'], run: () => { window.dispatchEvent(new CustomEvent('po:shortcuts:open')); } },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router, toast],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(needle) ||
        c.hint?.toLowerCase().includes(needle) ||
        c.keywords?.some((k) => k.includes(needle)),
    );
  }, [q, commands]);

  // Group for display
  const grouped = useMemo(() => {
    const map = new Map<string, Command[]>();
    for (const c of filtered) {
      const arr = map.get(c.group) ?? [];
      arr.push(c);
      map.set(c.group, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  // Reset highlight when filter changes
  useEffect(() => {
    setActiveIdx(0);
  }, [q]);

  async function runCommand(c: Command) {
    await c.run();
    close();
  }

  // Arrow keys + Enter to navigate results (only when modal open)
  useHotkeys(
    open
      ? [
          { key: 'ArrowDown', handler: () => setActiveIdx((i) => Math.min(i + 1, filtered.length - 1)) },
          { key: 'ArrowUp', handler: () => setActiveIdx((i) => Math.max(i - 1, 0)) },
          { key: 'Home', handler: () => setActiveIdx(0) },
          { key: 'End', handler: () => setActiveIdx(Math.max(0, filtered.length - 1)) },
          {
            key: 'Enter',
            allowInInputs: true,
            handler: () => {
              if (filtered[activeIdx]) runCommand(filtered[activeIdx]);
            },
          },
        ]
      : [],
  );

  let runningIdx = -1;
  return (
    <Modal open={open} onClose={close} title="" size="lg" className="p-0">
      <div className="relative">
        {/* Search input — rendered separately so we don't fight Modal's title block */}
        <div className="flex items-center gap-2 border-b border-border/60 bg-secondary/30 px-4 py-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm lệnh, trang, hoặc thao tác…"
            aria-label="Tìm lệnh"
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="rounded border border-border bg-card px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
            esc
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Không có lệnh nào khớp "{q}".
            </p>
          ) : (
            grouped.map(([group, items]) => (
              <div key={group} className="mb-2">
                <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group}
                </div>
                <ul role="listbox">
                  {items.map((c) => {
                    runningIdx += 1;
                    const isActive = runningIdx === activeIdx;
                    const Icon = c.icon;
                    return (
                      <li key={c.id} role="option" aria-selected={isActive}>
                        <button
                          type="button"
                          onClick={() => runCommand(c)}
                          onMouseEnter={() => setActiveIdx(runningIdx)}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition',
                            isActive
                              ? 'bg-primary/15 text-foreground'
                              : 'text-foreground/85 hover:bg-secondary',
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="flex-1 min-w-0">
                            <div className="truncate">{c.label}</div>
                            {c.hint ? (
                              <div className="truncate text-xs text-muted-foreground">{c.hint}</div>
                            ) : null}
                          </div>
                          {isActive ? (
                            <ArrowRight className="h-3.5 w-3.5 text-primary" />
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-secondary/30 px-4 py-2 text-[11px] text-muted-foreground">
          <span>
            <kbd className="rounded border border-border bg-card px-1 font-mono">↑</kbd>
            <kbd className="ml-1 rounded border border-border bg-card px-1 font-mono">↓</kbd>{' '}
            di chuyển
          </span>
          <span>
            <kbd className="rounded border border-border bg-card px-1 font-mono">↵</kbd> chọn
          </span>
          <span>
            <kbd className="rounded border border-border bg-card px-1 font-mono">esc</kbd> đóng
          </span>
        </div>
      </div>
    </Modal>
  );
}
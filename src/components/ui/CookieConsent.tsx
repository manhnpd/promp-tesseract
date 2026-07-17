'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { Cookie, X } from 'lucide-react';
import { Button } from '@/components/enhance/Select';

const STORAGE_KEY = 'cookie_consent_v1';

interface Consent {
  necessary: boolean; // always true
  analytics: boolean;
  ts: number;
}

function read(): Consent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Consent;
    if (typeof parsed.ts !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function CookieConsent() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [analytics, setAnalytics] = useState(true);

  useEffect(() => {
    const existing = read();
    if (!existing) {
      // Show after 1.5s to not interrupt initial render
      const t = setTimeout(() => setOpen(true), 1500);
      return () => clearTimeout(t);
    }
  }, []);

  function accept(all: boolean) {
    const consent: Consent = {
      necessary: true,
      analytics: all,
      ts: Date.now(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
    } catch {
      /* noop */
    }
    setOpen(false);
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="fixed inset-x-0 bottom-0 z-[60] p-3 sm:p-4 animate-fade-in"
    >
      <div className="mx-auto max-w-4xl rounded-2xl border border-border bg-card p-4 shadow-2xl">
        {!showSettings ? (
          <div className="flex flex-wrap items-center gap-3">
            <Cookie className="h-5 w-5 shrink-0 text-amber-500" />
            <div className="flex-1 min-w-[200px]">
              <p className="text-sm">
                <strong>🍪 Cookie?</strong> Chúng tôi dùng cookie để lưu session và (tuỳ chọn) phân tích lượng dùng. Không theo dõi cá nhân.
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setShowSettings(true)}>
                Tuỳ chỉnh
              </Button>
              <Button size="sm" variant="outline" onClick={() => accept(false)}>
                Chỉ cần thiết
              </Button>
              <Button size="sm" onClick={() => accept(true)}>
                Đồng ý tất cả
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <Cookie className="h-5 w-5 shrink-0 text-amber-500" />
              <p className="flex-1 text-sm">
                <strong>Tuỳ chỉnh cookie</strong>
              </p>
              <button
                onClick={() => setOpen(false)}
                aria-label="Đóng"
                className="rounded p-1 hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="flex items-start gap-2 rounded-lg border border-border bg-secondary/30 p-3 text-sm">
              <input type="checkbox" checked disabled className="mt-1" />
              <div>
                <div className="font-medium">Cần thiết</div>
                <p className="text-xs text-muted-foreground">
                  Session, CSRF protection, theme preference. Bắt buộc.
                </p>
              </div>
            </label>
            <label className="flex items-start gap-2 rounded-lg border border-border bg-secondary/30 p-3 text-sm">
              <input
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                className="mt-1"
              />
              <div>
                <div className="font-medium">Phân tích (tuỳ chọn)</div>
                <p className="text-xs text-muted-foreground">
                  Plausible analytics — ẩn danh, không cookie. Giúp chúng tôi cải thiện sản phẩm.
                </p>
              </div>
            </label>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setShowSettings(false)}>
                ← Quay lại
              </Button>
              <Button size="sm" onClick={() => accept(analytics)}>
                Lưu lựa chọn
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

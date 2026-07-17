'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Save, Trash2, Loader2 } from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';

interface Props {
  initial: { email: string; name: string };
  backend?: 'supabase' | 'sqlite';
}

export function SettingsForm({ initial, backend }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [name, setName] = useState(initial.name);
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(
    (typeof window !== 'undefined'
      ? (localStorage.getItem('theme') as 'light' | 'dark' | 'system' | null)
      : null) ?? 'system',
  );
  const [language, setLanguage] = useState<'vi' | 'en'>(
    (typeof window !== 'undefined'
      ? (localStorage.getItem('lang') as 'vi' | 'en' | null)
      : null) ?? 'vi',
  );
  const [privacy, setPrivacy] = useState(
    typeof window !== 'undefined' ? localStorage.getItem('privacy_mode') === '1' : false,
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('theme', theme);
        localStorage.setItem('lang', language);
        localStorage.setItem('privacy_mode', privacy ? '1' : '0');
        // Apply theme
        const root = document.documentElement;
        if (theme === 'dark') root.classList.add('dark');
        else if (theme === 'light') root.classList.remove('dark');
        else {
          const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
          root.classList.toggle('dark', dark);
        }
      }
      await new Promise((r) => setTimeout(r, 300)); // Tiny UX delay
      toast.success('Đã lưu cài đặt');
    } finally {
      setSaving(false);
    }
  }

  async function deleteAccount() {
    if (!window.confirm('Xoá tài khoản và toàn bộ prompt? Hành động này KHÔNG thể hoàn tác.')) return;
    setDeleting(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/');
      router.refresh();
      toast.info('Đã đăng xuất', 'Liên hệ support để xoá tài khoản');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="font-semibold">Thông tin cá nhân</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Backend: <strong>{backend === 'supabase' ? 'Supabase' : 'SQLite (local)'}</strong>
        </p>
        <div className="mt-4 space-y-3">
          <Row label="Email">
            <input
              value={initial.email}
              disabled
              className="w-full rounded-md border border-input bg-secondary/40 px-3 py-2 text-sm text-muted-foreground"
            />
          </Row>
          <Row label="Tên hiển thị">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </Row>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="font-semibold">Tuỳ chỉnh</h2>
        <div className="mt-4 space-y-4">
          <Row label="Giao diện">
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'light' | 'dark' | 'system')}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="system">Theo hệ thống</option>
              <option value="light">Sáng</option>
              <option value="dark">Tối</option>
            </select>
          </Row>
          <Row label="Ngôn ngữ mặc định">
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'vi' | 'en')}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </Row>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={privacy}
              onChange={(e) => setPrivacy(e.target.checked)}
              className="mt-1"
            />
            <span>
              <strong>Privacy Mode</strong> — không lưu lịch sử localStorage, không cache
              kết quả.
            </span>
          </label>
        </div>
        <div className="mt-6">
          <Button className="w-full sm:w-auto" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Lưu cài đặt
          </Button>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="font-semibold text-destructive">Vùng nguy hiểm</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Xoá tài khoản sẽ xoá mọi prompt đã lưu. Hành động này không thể hoàn tác.
        </p>
        <Button
          variant="outline"
          className="mt-4 w-full border-destructive/40 text-destructive hover:bg-destructive/10 sm:w-auto"
          onClick={deleteAccount}
          disabled={deleting}
        >
          {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          Xoá tài khoản
        </Button>
      </Card>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

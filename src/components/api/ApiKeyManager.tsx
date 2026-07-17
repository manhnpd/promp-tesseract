'use client';

import { useEffect, useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { Key, Copy, Trash2, Plus, Loader2, Check } from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';

interface ApiKeyRow {
  id: number;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked: boolean;
}

export function ApiKeyManager() {
  const { t } = useT();
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  async function load() {
    setLoading(true);
    try {
      const r = await fetch('/api/v1/keys');
      const d = await r.json();
      if (r.ok) setKeys(d.keys ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function create() {
    if (!name.trim()) {
      toast.warning('Nhập tên cho key');
      return;
    }
    setCreating(true);
    try {
      const r = await fetch('/api/v1/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.message || d.error);
      setNewKey(d.key);
      setName('');
      toast.success('Đã tạo API key', 'Copy ngay — chỉ hiển thị 1 lần');
      await load();
    } catch (err) {
      toast.error('Lỗi', err instanceof Error ? err.message : 'Không xác định');
    } finally {
      setCreating(false);
    }
  }

  async function revoke(id: number) {
    if (!window.confirm('Thu hồi key này? Ứng dụng dùng key sẽ ngừng hoạt động.')) return;
    try {
      const r = await fetch(`/api/v1/keys?id=${id}`, { method: 'DELETE' });
      if (!r.ok) {
        const d = await r.json();
        throw new Error(d.message);
      }
      toast.success('Đã thu hồi');
      await load();
    } catch (err) {
      toast.error('Lỗi', err instanceof Error ? err.message : 'Không xác định');
    }
  }

  async function copyKey() {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Không thể copy');
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Tạo key mới</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên (vd: My App Production)"
            maxLength={80}
            className="min-w-0 w-full flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <Button className="w-full sm:w-auto" onClick={create} disabled={creating}>
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Tạo
          </Button>
        </div>
      </div>

      {newKey ? (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <div className="font-semibold text-amber-700 dark:text-amber-300">
            🔐 Key mới (chỉ hiển thị 1 lần — copy ngay):
          </div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="w-full break-all rounded bg-background p-2 text-xs sm:flex-1">
              {newKey}
            </code>
            <Button className="w-full sm:w-auto" size="sm" variant="outline" onClick={copyKey}>
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>
      ) : null}

      <div>
        <h3 className="mb-2 text-xs font-medium text-muted-foreground">API keys của bạn ({keys.length})</h3>
        {keys.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Chưa có key nào. Tạo key ở trên để bắt đầu.
          </p>
        ) : (
          <div className="space-y-2">
            {keys.map((k) => (
              <Card key={k.id} className="flex items-center justify-between p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <Key className="h-4 w-4 text-muted-foreground" />
                    {k.name}
                    {k.revoked ? (
                      <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs text-destructive">
                        đã thu hồi
                      </span>
                    ) : (
                      <code className="text-xs text-muted-foreground">
                        {k.prefix}…
                      </code>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    Tạo {new Date(k.created_at).toLocaleDateString('vi-VN')}
                    {k.last_used_at ? ` · dùng ${new Date(k.last_used_at).toLocaleString('vi-VN')}` : ''}
                  </div>
                </div>
                {!k.revoked ? (
                  <button
                    onClick={() => revoke(k.id)}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    title="Thu hồi"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { Loader2, Sparkles, Mail, Check } from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';

export function ForgotPasswordForm() {
  const { t } = useT();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDevLink(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || body.error);
      setDone(true);
      if (body.devResetUrl) setDevLink(body.devResetUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <Card className="mx-auto w-full max-w-md p-6 sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <Check className="h-5 w-5" />
          </span>
          <h1 className="text-2xl font-bold">Kiểm tra email của bạn</h1>
          <p className="text-sm text-muted-foreground">
            Nếu email <strong>{email}</strong> đã đăng ký, chúng tôi đã gửi link đặt
            lại mật khẩu. Vui lòng kiểm tra hộp thư (kể cả spam).
          </p>
          {devLink ? (
            <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
              <p className="mb-1 font-semibold">🔧 Dev mode</p>
              <p>Email chưa được cấu hình. Click link dưới để đặt lại mật khẩu:</p>
              <Link
                href={devLink}
                className="mt-2 block break-all rounded bg-background p-2 font-mono text-xs underline"
              >
                {devLink}
              </Link>
            </div>
          ) : null}
          <Link href="/login" className="mt-2 text-sm text-primary hover:underline">
            ← Quay lại đăng nhập
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card className="mx-auto w-full max-w-md p-6 sm:p-8">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground">
          <Sparkles className="h-5 w-5" />
        </span>
        <h1 className="text-2xl font-bold">Quên mật khẩu?</h1>
        <p className="text-sm text-muted-foreground">
          Nhập email đăng ký, chúng tôi sẽ gửi link đặt lại mật khẩu.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Email</span>
          <div className="relative">
            <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              autoComplete="email"
              className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="you@example.com"
            />
          </div>
        </label>
        {error ? (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Gửi link đặt lại'}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-muted-foreground">
        Nhớ mật khẩu rồi?{' '}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Đăng nhập
        </Link>
      </p>
    </Card>
  );
}

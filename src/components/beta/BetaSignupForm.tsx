'use client';

import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { Card } from '@/components/enhance/Select';
import { Loader2, CheckCircle2 } from 'lucide-react';

const USE_CASES = [
  'Marketing / copywriting',
  'Lập trình / debug code',
  'Phân tích dữ liệu / research',
  'Viết bài / content',
  'Khác',
];

export function BetaSignupForm() {
  const { t } = useT();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [useCase, setUseCase] = useState('');
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/beta/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name, useCase, source }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Đăng ký thất bại. Vui lòng thử lại.');
        return;
      }
      setDone(true);
    } catch {
      setError('Lỗi kết nối. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <Card className="glass p-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-500" />
        <h2 className="mt-4 text-xl font-semibold">Cảm ơn bạn đã đăng ký!</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Chúng tôi sẽ liên hệ trong 1-2 ngày làm việc. Nếu cần gấp, email trực tiếp tới{' '}
          <a className="underline" href="mailto:hello@promp-tesseract.app">
            hello@promp-tesseract.app
          </a>
          .
        </p>
        <a
          href={`/signup?beta=${
            typeof window !== 'undefined'
              ? new URLSearchParams(window.location.search).get('key') ?? ''
              : ''
          }`}
          className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground"
        >
          Tạo tài khoản ngay →
        </a>
      </Card>
    );
  }

  return (
    <Card className="glass p-6 sm:p-8">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="text-sm font-medium" htmlFor="beta-email">
            Email <span className="text-destructive">*</span>
          </label>
          <input
            id="beta-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ban@example.com"
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <div>
          <label className="text-sm font-medium" htmlFor="beta-name">
            Tên hiển thị
          </label>
          <input
            id="beta-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nguyễn Văn A"
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <div>
          <label className="text-sm font-medium" htmlFor="beta-use">
            Bạn sẽ dùng cho việc gì?
          </label>
          <select
            id="beta-use"
            value={useCase}
            onChange={(e) => setUseCase(e.target.value)}
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="">— Chọn —</option>
            {USE_CASES.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium" htmlFor="beta-source">
            Bạn biết chúng tôi qua đâu? (tùy chọn)
          </label>
          <input
            id="beta-source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="TinhTe, Voz, bạn bè giới thiệu, ..."
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : null}
        <button
          type="submit"
          disabled={loading || !email}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {loading ? 'Đang gửi...' : 'Đăng ký tham gia beta'}
        </button>
      </form>
    </Card>
  );
}

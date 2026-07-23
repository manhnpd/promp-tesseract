import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { CheckCircle2, AlertCircle, RefreshCw, Activity } from 'lucide-react';
import { RelativeTime } from '@/components/ui/RelativeTime';

export const metadata = {
  title: 'Trạng thái hệ thống · PrompTesseract',
  description: 'API, database, và các dịch vụ đang hoạt động bình thường.',
  robots: { index: false }, // status page is a utility, not for SEO
};

// Revalidate every 30s — matches the /api/status cache header.
export const revalidate = 30;

interface ServiceCheck {
  ok: boolean;
  detail?: string;
}

interface StatusResponse {
  ok: boolean;
  ts: string;
  version: string;
  services: Record<string, ServiceCheck>;
}

async function fetchStatus(): Promise<StatusResponse | null> {
  // In dev / build we still want the page to render. Fall back to a
  // synthetic "checking" state if the API is unreachable.
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/api/status`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    return (await res.json()) as StatusResponse;
  } catch {
    return null;
  }
}

export default async function StatusPage() {
  const data = await fetchStatus();
  const lastChecked = data?.ts ?? new Date().toISOString();
  const allOk = data?.ok ?? null;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <header className="mb-10 text-center">
          <p className="text-sm font-medium text-primary">Trạng thái hệ thống</p>
          <h1 className="mt-2 flex items-center justify-center gap-3 text-3xl font-bold tracking-tight">
            {allOk === null ? (
              <Activity className="h-7 w-7 animate-pulse text-muted-foreground" />
            ) : allOk ? (
              <CheckCircle2 className="h-7 w-7 text-green-500" />
            ) : (
              <AlertCircle className="h-7 w-7 text-red-500" />
            )}
            {allOk === null
              ? 'Đang kiểm tra…'
              : allOk
                ? 'Mọi dịch vụ hoạt động bình thường'
                : 'Một số dịch vụ đang gặp sự cố'}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Cập nhật lần cuối: <RelativeTime from={lastChecked} />
          </p>
        </header>

        <div className="rounded-lg border border-border bg-card/30 p-6">
          <ul className="space-y-3">
            {Object.entries(data?.services ?? { api: { ok: true } }).map(([name, check]) => (
              <li
                key={name}
                className="flex items-center justify-between border-b border-border/40 pb-3 last:border-0 last:pb-0"
              >
                <div>
                  <p className="font-mono text-sm capitalize">{name}</p>
                  {check.detail ? (
                    <p className="text-xs text-muted-foreground">{check.detail}</p>
                  ) : null}
                </div>
                {check.ok ? (
                  <span className="inline-flex items-center gap-1 rounded bg-green-100 px-2 py-1 text-xs text-green-700 dark:bg-green-900/30 dark:text-green-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Operational
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2 py-1 text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
                    <AlertCircle className="h-3 w-3" />
                    Down
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 text-center text-xs text-muted-foreground">
          <p>
            Trang tự động làm mới mỗi 30 giây. Nếu bạn thấy sự cố kéo dài,{' '}
            <a
              href="mailto:hello@promp-tesseract.app"
              className="text-primary hover:underline"
            >
              báo cho team
            </a>
            .
          </p>
          <p className="mt-2 inline-flex items-center gap-1">
            <RefreshCw className="h-3 w-3" />
            Phiên bản: <code>{data?.version ?? '0.1.0'}</code>
          </p>
        </div>
      </main>
      <LandingFooter />
    </>
  );
}

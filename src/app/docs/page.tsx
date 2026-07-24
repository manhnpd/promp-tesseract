import Link from 'next/link';
import { Code, Key, AlertTriangle } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { ApiKeyManagerLazy } from '@/components/api/ApiKeyManagerLazy';

import { getServerLocale, serverT } from '@/lib/i18n-server';

// API docs page copy is essentially static. `getServerLocale` reads a
// cookie which opts this page into dynamic rendering — the `revalidate`
// constant is kept here as a marker that "this is content, not user
// data" so a future refactor that moves the locale lookup into a
// <Suspense> child can lift the page back onto ISR without revisiting
// the file. Other gated pages (settings, dashboard, billing) follow
// the same pattern.
export const revalidate = 3600;

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `$API Docs · PrompTesseract Public API · PrompTesseract` };
}


export default function DocsPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <h1 className="text-4xl font-bold">Public API Documentation</h1>
        <p className="mt-3 text-muted-foreground">
          Dùng PrompTesseract programmatically qua REST API. Cần API key — tạo ở
          dưới.
        </p>

        <div className="mt-8 rounded-2xl border border-border bg-card/40 p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Key className="h-5 w-5 text-primary" />
            API Keys
          </h2>
          <ApiKeyManagerLazy />
        </div>

        <section className="mt-12">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Code className="h-6 w-6 text-primary" />
            POST /api/v1/enhance
          </h2>
          <p className="mt-2 text-muted-foreground">
            Tối ưu prompt. Tương đương với nút "Tối ưu prompt" trên web.
          </p>

          <h3 className="mt-6 font-semibold">Request</h3>
          <CodeBlock lang="bash" code={`curl -X POST https://your-domain.com/api/v1/enhance \\
  -H "Authorization: Bearer po_live_xxxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "prompt": "viết bài về AI",
    "framework": "costar",
    "language": "vi",
    "granularity": "moderate"
  }'`} />

          <h3 className="mt-6 font-semibold">Body Parameters</h3>
          <ul className="mt-2 space-y-1 text-sm">
            <li><code>prompt</code> · string · <strong>bắt buộc</strong> · ≤ 4000 chars</li>
            <li><code>framework</code> · enum · mặc định <code>auto</code> · costar | crispe | risen | ape</li>
            <li><code>language</code> · enum · mặc định <code>en</code> · vi | en</li>
            <li><code>granularity</code> · enum · mặc định <code>moderate</code> · minimal | moderate | rewrite</li>
            <li><code>model</code> · string · optional · claude-haiku | gpt-4o-mini | gemini-flash (Pro tier)</li>
          </ul>

          <h3 className="mt-6 font-semibold">Response (200)</h3>
          <CodeBlock lang="json" code={`{
  "enhanced": "Bạn là một content strategist...",
  "changes": [
    { "what": "Thêm role", "why": "Giúp tone chuyên nghiệp" }
  ],
  "quality": {
    "clarity": 95,
    "specificity": 90,
    "completeness": 92,
    "structure": 95,
    "effectiveness": 94
  },
  "model": "gemini-flash",
  "tokens": { "input": 1100, "output": 850 }
}`} />

          <h3 className="mt-6 font-semibold">Errors</h3>
          <ul className="mt-2 space-y-1 text-sm">
            <li><code>401 unauthorized</code> — Thiếu/sai API key</li>
            <li><code>400 validation</code> — Thiếu field bắt buộc hoặc vượt max length</li>
            <li><code>402 quota_exceeded</code> — Vượt quota gói hiện tại</li>
            <li><code>502 ai_failed</code> — LLM provider lỗi</li>
          </ul>
        </section>

        <section className="mt-12 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-amber-700 dark:text-amber-300">
          <h3 className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4" />
            Rate limits
          </h3>
          <ul className="mt-2 text-sm">
            <li><strong>Free</strong>: 100 calls / ngày</li>
            <li><strong>Pro</strong>: 5.000 calls / ngày</li>
            <li><strong>Team</strong>: 50.000 calls / ngày</li>
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-bold">Endpoints</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Public stable API surface (all require{' '}
            <code className="rounded bg-secondary px-1">Authorization: Bearer po_live_…</code>
            ). Nội bộ <code>/api/refine</code>, <code>/api/chain</code>,{' '}
            <code>/api/batch</code> vẫn cookie-auth — v1 wrappers sẽ ra sau.
          </p>
          <div className="mt-4 overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left">Method</th>
                  <th className="px-4 py-2 text-left">Endpoint</th>
                  <th className="px-4 py-2 text-left">Mô tả</th>
                </tr>
              </thead>
              <tbody>
                <EndpointRow method="POST" path="/api/v1/enhance" desc="Tối ưu prompt" />
                <EndpointRow method="GET" path="/api/v1/keys" desc="Liệt kê API keys của bạn" />
                <EndpointRow method="POST" path="/api/v1/keys" desc="Tạo API key mới" />
                <EndpointRow method="DELETE" path="/api/v1/keys?id=1" desc="Thu hồi API key" />
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-12 rounded-lg border border-border bg-card/40 p-6 text-center">
          <h3 className="text-lg font-bold">Sẵn sàng tích hợp?</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Tạo API key ở trên, gọi <code>POST /api/v1/enhance</code> và bắt đầu.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link
              href="/pricing"
              className="inline-flex h-10 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90"
            >
              Xem gói Pro
            </Link>
            <Link
              href="/"
              className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 hover:bg-secondary"
            >
              ← Về trang chủ
            </Link>
          </div>
        </section>
      </main>
      <LandingFooter />
    </>
  );
}

function CodeBlock({ lang: _lang, code }: { lang: string; code: string }) {
  return (
    <pre className="mt-3 overflow-x-auto rounded-lg bg-secondary/50 p-4 text-xs leading-relaxed">
      <code>{code}</code>
    </pre>
  );
}

function EndpointRow({
  method,
  path,
  desc,
}: {
  method: string;
  path: string;
  desc: string;
}) {
  return (
    <tr className="border-t border-border/40">
      <td className="px-4 py-2 font-mono text-xs">
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] ${
            method === 'GET'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : method === 'POST'
                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
          }`}
        >
          {method}
        </span>
      </td>
      <td className="px-4 py-2 font-mono text-xs">{path}</td>
      <td className="px-4 py-2">{desc}</td>
    </tr>
  );
}

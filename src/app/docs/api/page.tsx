import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, Gauge, KeyRound, Terminal } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { ApiReference } from './ApiReference';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
const PAGE_URL = `${APP_URL}/docs/api`;

export const metadata: Metadata = {
  title: 'Tài liệu Public API',
  description:
    'Tích hợp PrompTesseract qua REST API: OpenAPI 3.1, xác thực X-API-Key, ví dụ curl, schema request/response và giới hạn 60 request mỗi phút.',
  alternates: { canonical: PAGE_URL },
  openGraph: {
    type: 'website',
    title: 'PrompTesseract Public API — Tài liệu OpenAPI 3.1',
    description:
      'Khám phá endpoint tối ưu prompt, thử request trực tiếp và tải OpenAPI spec cho SDK của bạn.',
    url: PAGE_URL,
    siteName: 'PrompTesseract',
    locale: 'vi_VN',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PrompTesseract Public API',
    description: 'OpenAPI 3.1, ví dụ curl và API explorer tương tác.',
  },
};

const enhanceCurl = `curl --request POST "${APP_URL}/api/v1/enhance" \\
  --header "X-API-Key: po_live_YOUR_KEY" \\
  --header "Content-Type: application/json" \\
  --data '{
    "prompt": "Viết bài marketing cho ứng dụng quản lý chi tiêu",
    "framework": "costar",
    "language": "vi",
    "model": "gemini-flash"
  }'`;

const healthCurl = `curl "${APP_URL}/api/v1/enhance"`;

export default function ApiDocsPage() {
  return (
    <>
      <Header />
      <main>
        <section className="border-b border-border/70">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 lg:grid-cols-[minmax(0,1fr)_22rem] lg:py-20">
            <div>
              <div className="mb-5 flex items-center gap-2 text-sm text-muted-foreground">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <Link href="/docs" className="transition hover:text-foreground">
                  Tài liệu
                </Link>
                <span aria-hidden="true">/</span>
                <span className="text-foreground">Public API</span>
              </div>
              <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                OpenAPI 3.1 · v1
              </p>
              <h1 className="max-w-3xl font-serif text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
                Từ một request đến prompt production-ready.
              </h1>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-muted-foreground">
                Tích hợp bốn framework prompt engineering vào sản phẩm của bạn bằng một endpoint ổn định,
                schema rõ ràng và API explorer có thể chạy ngay trên trang này.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/signup"
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Tạo tài khoản
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-card px-5 text-sm font-semibold transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Mở dashboard
                </Link>
                <a
                  href="/api/v1/openapi.json"
                  className="inline-flex h-11 items-center rounded-lg px-4 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Xem JSON spec
                </a>
              </div>
            </div>

            <aside className="glass h-fit rounded-2xl p-6" aria-label="Thông tin API">
              <dl className="space-y-5">
                <ApiFact
                  icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                  label="Xác thực"
                  value="X-API-Key"
                />
                <ApiFact
                  icon={<Gauge className="h-4 w-4" aria-hidden="true" />}
                  label="Giới hạn"
                  value="60 request / phút / key"
                />
                <ApiFact
                  icon={<Terminal className="h-4 w-4" aria-hidden="true" />}
                  label="Endpoint"
                  value="POST /api/v1/enhance"
                />
              </dl>
              <p className="mt-6 border-t border-border/70 pt-5 text-sm leading-6 text-muted-foreground">
                Đăng nhập rồi gọi <code className="font-mono text-foreground">POST /api/v1/keys</code> hoặc
                mở dashboard để tạo key. Key chỉ hiển thị một lần.
              </p>
            </aside>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:py-16" aria-labelledby="curl-heading">
          <div className="mb-7 max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Chạy request đầu tiên
            </p>
            <h2 id="curl-heading" className="mt-2 font-serif text-3xl font-semibold tracking-tight">
              Sao chép, thay API key, gửi.
            </h2>
            <p className="mt-3 leading-7 text-muted-foreground">
              Header giới hạn <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code> và{' '}
              <code>X-RateLimit-Reset</code> có trong mọi response API.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <CodeExample title="Tối ưu prompt" code={enhanceCurl} />
            <CodeExample title="Health check" code={healthCurl} />
          </div>
        </section>

        <section className="border-y border-border/70 bg-card/45" aria-labelledby="reference-heading">
          <div className="mx-auto max-w-7xl px-2 py-14 sm:px-4 sm:py-16">
            <div className="mx-auto mb-8 max-w-6xl px-2">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
                API explorer
              </p>
              <h2 id="reference-heading" className="mt-2 font-serif text-3xl font-semibold tracking-tight">
                Thử endpoint từ schema thật.
              </h2>
              <p className="mt-3 max-w-2xl leading-7 text-muted-foreground">
                Chọn “Authorize”, nhập API key rồi dùng “Try it out”. Explorer đọc trực tiếp spec tĩnh tại{' '}
                <code>/api/v1/openapi.json</code>.
              </p>
            </div>
            <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm [color-scheme:light]">
              <ApiReference />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-16 text-center sm:py-20">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Sẵn sàng tích hợp?
          </p>
          <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
            Tạo key và gửi prompt đầu tiên hôm nay.
          </h2>
          <p className="mx-auto mt-4 max-w-xl leading-7 text-muted-foreground">
            Tài khoản miễn phí giúp bạn bắt đầu với Gemini Flash. Nâng cấp khi cần thêm model và quota.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/signup"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Đăng ký miễn phí
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-11 items-center rounded-lg border border-border bg-card px-5 text-sm font-semibold transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Đến dashboard
            </Link>
          </div>
        </section>
      </main>
      <LandingFooter />
    </>
  );
}

function ApiFact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </span>
      <div>
        <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</dt>
        <dd className="mt-1 font-mono text-sm font-semibold">{value}</dd>
      </div>
    </div>
  );
}

function CodeExample({ title, code }: { title: string; code: string }) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-border bg-foreground text-background shadow-sm">
      <figcaption className="flex items-center gap-2 border-b border-background/15 px-4 py-3 font-mono text-xs">
        <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
        {title}
      </figcaption>
      <pre className="overflow-x-auto p-5 font-mono text-xs leading-6 sm:text-sm">
        <code>{code}</code>
      </pre>
    </figure>
  );
}

import Link from 'next/link';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { CheckCircle2, Clock, Sparkles, Bug, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';

// Roadmap is content-driven and only changes when we ship a new column
// or move an item. Re-render at most every 30 minutes so a deploy or
// data edit propagates without forcing a redeploy. `getServerLocale()`
// is only called inside `generateMetadata`; the page body itself is
// static. The shared `Header` reads its own cookies behind a future
// Suspense lift — until then, `revalidate` is the marker for that
// intent (and makes the page eligible for static optimisation once the
// header stops forcing dynamic rendering).
export const revalidate = 1800;

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `${serverT('Roadmap', locale)} · PrompTesseract`,
    description:
      'Tính năng đang làm, sắp ra mắt và đang chờ ưu tiên. Minh bạch — bạn có thể vote và đóng góp ý tưởng.',
  };
}

interface Item {
  title: string;
  status: 'done' | 'in_progress' | 'planned' | 'idea';
  /** Optional description for context */
  detail?: string;
}

interface Column {
  key: 'now' | 'next' | 'later';
  title: string;
  icon: typeof Clock;
  items: Item[];
}

const COLUMNS: Column[] = [
  {
    key: 'now',
    title: 'Đang phát triển',
    icon: Clock,
    items: [
      {
        title: 'API public v1 (/api/v1/enhance)',
        status: 'done',
        detail: 'OpenAPI spec + docs page live. Cần API key từ admin.',
      },
      {
        title: 'In-app feedback widget',
        status: 'done',
        detail: 'Floating button → /api/feedback. Admin có view tại /admin/beta.',
      },
      {
        title: 'Tự động nâng cấp Pro cho beta',
        status: 'done',
        detail: 'Env BETA_SIGNUP_CODE → ?beta=KEY trong URL.',
      },
      {
        title: 'Chia sẻ prompt công khai',
        status: 'done',
        detail: 'Nút Share trong Dashboard → /gallery/<id> với OG tags.',
      },
    ],
  },
  {
    key: 'next',
    title: 'Sắp ra mắt (2-4 tuần)',
    icon: Sparkles,
    items: [
      {
        title: 'Tiện ích mở rộng Chrome / Firefox',
        status: 'planned',
        detail: 'Bôi đen prompt trên bất kỳ trang nào → tối ưu ngay.',
      },
      {
        title: 'API keys + rate limit per key',
        status: 'planned',
        detail: 'Cho dev tích hợp /api/v1/enhance vào sản phẩm của họ.',
      },
      {
        title: 'Workspace cho team',
        status: 'planned',
        detail: 'Thư viện prompt chung, quản lý thành viên, phân quyền xem/sửa.',
      },
      {
        title: 'Prompt chaining (multi-step)',
        status: 'planned',
        detail: 'Nghiên cứu → nháp → phản biện → viết lại. API đã có ở /api/chain.',
      },
    ],
  },
  {
    key: 'later',
    title: 'Sau này (đang ưu tiên)',
    icon: Wrench,
    items: [
      {
        title: 'Marketplace seller flow',
        status: 'idea',
        detail: 'Auto-payout cho seller và công cụ quản lý danh sách listing nâng cao.',
      },
      {
        title: 'Mobile app (iOS / Android)',
        status: 'idea',
        detail: 'React Native, dùng chung core với web.',
      },
      {
        title: 'Tiếng Anh (i18n)',
        status: 'idea',
        detail: 'i18n keys đã có, copy EN chưa viết.',
      },
      {
        title: 'B2B SSO (SAML / OIDC)',
        status: 'idea',
        detail: 'Cho doanh nghiệp muốn tích hợp với IdP của họ.',
      },
    ],
  },
];

const STATUS_STYLES: Record<Item['status'], string> = {
  done: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  in_progress: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  planned: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  idea: 'bg-secondary text-secondary-foreground',
};

const STATUS_LABELS: Record<Item['status'], string> = {
  done: 'Đã xong',
  in_progress: 'Đang làm',
  planned: 'Kế tiếp',
  idea: 'Ý tưởng',
};

export default async function RoadmapPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <header className="mb-10 text-center">
          <p className="text-sm font-medium text-primary">Roadmap</p>
          <h1 className="mt-2 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            Tính năng đang và sắp ra mắt
          </h1>
          <p className="mt-4 text-balance text-muted-foreground">
            Minh bạch — bạn thấy chính xác team đang làm gì. Có ý tưởng?{' '}
            <Link href="/beta" className="text-primary hover:underline">
              Gửi qua form beta
            </Link>{' '}
            hoặc bấm nút Phản hồi.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {COLUMNS.map((col) => {
            const Icon = col.icon;
            return (
              <div
                key={col.key}
                className="rounded-lg border border-border bg-card/30 p-4"
              >
                <div className="mb-3 flex items-center gap-2 border-b border-border/40 pb-2">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    {col.title}
                  </h2>
                </div>
                <ul className="space-y-3">
                  {col.items.map((item, i) => (
                    <li
                      key={`${col.key}-${i}`}
                      className="rounded border border-border/40 bg-background/50 p-3"
                    >
                      <div className="flex items-start gap-2">
                        {item.status === 'done' ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                        ) : item.status === 'in_progress' ? (
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                        ) : item.status === 'planned' ? (
                          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                        ) : (
                          <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                        <div className="flex-1">
                          <p className="text-sm font-medium">{item.title}</p>
                          {item.detail ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {item.detail}
                            </p>
                          ) : null}
                          <span
                            className={cn(
                              'mt-2 inline-block rounded px-1.5 py-0.5 text-xs',
                              STATUS_STYLES[item.status],
                            )}
                          >
                            {STATUS_LABELS[item.status]}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="mt-12 rounded-lg border border-border/40 bg-card/30 p-6 text-center">
          <h2 className="text-lg font-semibold">Bạn muốn vote cho tính năng nào?</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Gửi feedback qua widget ở góc dưới phải, hoặc email trực tiếp tới team.
          </p>
        </div>
      </main>
      <LandingFooter />
    </>
  );
}

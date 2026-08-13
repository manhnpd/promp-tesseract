import Link from 'next/link';
import { Activity, BookOpen, Coins, Sparkles } from 'lucide-react';
import { dataListMyPrompts } from '@/lib/data';
import { getTokenUsage, type Plan } from '@/lib/repos/subscriptions';
import { RelativeTime } from '@/components/ui/RelativeTime';

const PLAN_BENEFITS: Record<Plan, string[]> = {
  free: [
    '15 lượt enhance + 20 lượt test mỗi ngày',
    'Lưu tối đa 50 prompt cá nhân',
    'Đăng công khai lên Gallery',
    'Hỗ trợ CO-STAR, CRISPE, RISEN, APE',
  ],
  pro: [
    '300 lượt enhance mỗi ngày, 1M token / tháng',
    'Dùng Claude Haiku 4.5, GPT-4o mini, Gemini 2.5 Flash',
    'Magic Refine + Test prompt trực tiếp',
    'Xuất DOCX / TXT, lưu không giới hạn',
  ],
  team: [
    '2.000 lượt/ngày, token không giới hạn',
    'Mọi tính năng Pro cho cả team',
    'Shared prompt library (sắp ra)',
    'SLA ưu tiên + hỗ trợ 24/7',
  ],
};

/**
 * Server component — composes existing data sources to render a usage
 * stats card on the /settings page.
 *
 * Reads:
 *  - getTokenUsage(userId)        — current month quota
 *  - dataListMyPrompts(userId)    — recent prompts + counts
 *
 * Reuses: PLAN_BENEFITS (from PlanCard) for plan summary.
 */
export async function UsageStats({ userId }: { userId: string }) {
  const [usage, prompts] = await Promise.all([
    getTokenUsage(Number(userId)),
    dataListMyPrompts(userId, 100),
  ]);

  const totalPrompts = prompts.length;
  const publicCount = prompts.filter((p) => p.is_public).length;
  const lastPrompt = prompts[0] ?? null;

  const pct = usage.unlimited ? 0 : usage.quota > 0 ? usage.used / usage.quota : 0;
  const pctLabel = usage.unlimited ? '∞' : `${Math.round(pct * 100)}%`;
  const barColor =
    pct >= 0.85 ? 'bg-red-500' : pct >= 0.5 ? 'bg-amber-500' : 'bg-emerald-500';

  return (
    <section className="rounded-2xl border border-border bg-card/40 p-5 backdrop-blur-md sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Sử dụng & Hoạt động</h2>
        <Link
          href="/pricing"
          className="text-xs font-medium text-primary hover:underline"
        >
          Nâng cấp →
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          icon={<Coins className="h-4 w-4 text-primary" />}
          label="Token tháng này"
          value={
            usage.unlimited
              ? '∞'
              : `${usage.used.toLocaleString('vi-VN')} / ${usage.quota.toLocaleString('vi-VN')}`
          }
          sub={usage.unlimited ? 'Không giới hạn' : `${pctLabel} đã dùng`}
          progress={usage.unlimited ? null : { pct, color: barColor }}
        />
        <StatTile
          icon={<BookOpen className="h-4 w-4 text-sky-500" />}
          label="Prompt đã tạo"
          value={totalPrompts.toLocaleString('vi-VN')}
          sub={`${publicCount} công khai`}
        />
        <StatTile
          icon={<Sparkles className="h-4 w-4 text-emerald-500" />}
          label="Gói hiện tại"
          value={capitalize(planFromQuota(usage.quota))}
          sub={
            usage.unlimited
              ? 'Không giới hạn'
              : `Reset ${new Date(usage.resetAt).toLocaleDateString('vi-VN')}`
          }
        />
        <StatTile
          icon={<Activity className="h-4 w-4 text-amber-500" />}
          label="Hoạt động gần nhất"
          value={
            lastPrompt ? <RelativeTime from={lastPrompt.created_at} /> : '—'
          }
          sub={lastPrompt ? truncate(lastPrompt.enhanced, 28) : 'Chưa có prompt nào'}
        />
      </div>

      <div className="mt-5 rounded-lg border border-border/60 bg-secondary/30 p-3 text-xs">
        <div className="font-semibold text-foreground">
          Quyền lợi gói {capitalize(planFromQuota(usage.quota))}
        </div>
        <ul className="mt-1.5 space-y-1 text-muted-foreground">
          {PLAN_BENEFITS[planFromQuota(usage.quota)].map((b) => (
            <li key={b} className="flex items-start gap-1.5">
              <span className="mt-1 inline-block h-1 w-1 shrink-0 rounded-full bg-primary" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

interface StatTileProps {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  progress?: { pct: number; color: string } | null;
}

function StatTile({ icon, label, value, sub, progress }: StatTileProps) {
  return (
    <div className="rounded-lg border border-border/60 bg-secondary/40 p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-1 text-base font-semibold tabular-nums">{value}</div>
      {sub ? <div className="mt-0.5 text-[11px] text-muted-foreground">{sub}</div> : null}
      {progress ? (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-foreground/10">
          <div
            className={progress.color + ' h-full transition-all'}
            style={{ width: `${Math.max(2, Math.min(100, progress.pct * 100))}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + '…' : s;
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function planFromQuota(quota: number): Plan {
  if (quota >= 10_000_000) return 'team';
  if (quota > 50_000) return 'pro';
  return 'free';
}
import Link from 'next/link';
import {
  Megaphone,
  PenTool,
  Code2,
  Briefcase,
  Search,
  Headphones,
  Mail,
  Share2,
  Megaphone as MegaphoneAlt,
  FileText,
  Video,
  Newspaper,
  GitPullRequest,
  BookOpen,
  Bug,
  Phone,
  MonitorPlay,
  FileSignature,
  Users,
  PieChart,
  Database,
  Wrench,
  BookText,
  Receipt,
  Activity,
  ArrowUpRight,
  type LucideIcon,
} from 'lucide-react';
import {
  TEMPLATES,
  SUB_CATEGORIES,
  TEMPLATE_CATEGORIES,
  type SubCategory,
  type Template,
  type TemplateCategory,
} from '@/data/templates';
import { cn } from '@/lib/utils';

/**
 * 18 sub-categories grouped by 6 main categories. Each sub-category
 * is a clickable card; clicking goes to /templates?sub=<id> for the
 * sub-category detail.
 *
 * Per-main category:
 *   - Section header: parent icon + name (display serif)
 *   - 3 sub-category cards in a row (lg) / 2-col (sm) / 1-col
 *   - Each card: sub-icon (with parent gradient) + label + blurb
 *     + count badge + arrow
 */

const PARENT_META: Array<{
  id: TemplateCategory;
  icon: LucideIcon;
  title: string;
  blurb: string;
  gradient: string;
  textColor: string;
}> = [
  { id: 'marketing', icon: Megaphone, title: 'Marketing', blurb: 'Email, social, paid — mọi kênh acquisition.', gradient: 'from-cyan-400 to-blue-500', textColor: 'text-cyan-300' },
  { id: 'content',   icon: PenTool,    title: 'Content',   blurb: 'Blog, video, newsletter — kể chuyện nhất quán.',     gradient: 'from-emerald-400 to-teal-500', textColor: 'text-emerald-300' },
  { id: 'engineering', icon: Code2,     title: 'Engineering', blurb: 'Code, docs, incidents — chuẩn hoá quy trình dev.',  gradient: 'from-orange-400 to-amber-500', textColor: 'text-orange-300' },
  { id: 'sales',      icon: Briefcase, title: 'Sales',      blurb: 'Outreach, demos, closing — từ cold call tới renew.', gradient: 'from-rose-400 to-red-500', textColor: 'text-rose-300' },
  { id: 'research',   icon: Search,     title: 'Research',   blurb: 'User, market, data — insights để ship đúng.',    gradient: 'from-teal-400 to-cyan-500', textColor: 'text-teal-300' },
  { id: 'support',    icon: Headphones, title: 'Support',    blurb: 'Tickets, KB, ops — giữ customer happy.',        gradient: 'from-violet-400 to-purple-500', textColor: 'text-violet-300' },
];

// Lucide icon lookup. The sub-category data only stores the icon
// name; we resolve the actual component here so the data file
// stays serializable.
const SUB_ICONS = {
  mail: Mail,
  'share-2': Share2,
  megaphone: MegaphoneAlt,
  'file-text': FileText,
  video: Video,
  newspaper: Newspaper,
  'git-pull-request': GitPullRequest,
  'book-open': BookOpen,
  bug: Bug,
  phone: Phone,
  'monitor-play': MonitorPlay,
  'file-signature': FileSignature,
  users: Users,
  'pie-chart': PieChart,
  database: Database,
  wrench: Wrench,
  'book-text': BookText,
  activity: Activity,
} as const;

function getSubIcon(name: string | undefined): LucideIcon {
  if (name && name in SUB_ICONS) {
    return SUB_ICONS[name as keyof typeof SUB_ICONS];
  }
  return Megaphone;
}

function countBySubCategory(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of TEMPLATES) {
    if (!t.subCategory) continue;
    counts[t.subCategory] = (counts[t.subCategory] ?? 0) + 1;
  }
  return counts;
}

export function CategoryGrid({ parent }: { parent?: TemplateCategory } = {}) {
  const counts = countBySubCategory();

  const groups = parent
    ? PARENT_META.filter((p) => p.id === parent)
    : PARENT_META;

  return (
    <div className="space-y-12">
      {parent ? null : (
        <header>
          <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
            Thư viện
          </p>
          <h2 className="mt-2 font-display text-4xl font-light tracking-tight text-white sm:text-5xl">
            Browse by category
          </h2>
          <p className="mt-3 max-w-2xl font-body text-sm leading-relaxed text-white/60">
            Tìm prompt theo vai trò hoặc use case — 18 sub-categories
            được editorial team tuyển chọn.
          </p>
        </header>
      )}

      {groups.map((parent) => {
        const subs: SubCategory[] = SUB_CATEGORIES.filter(
          (s) => s.parent === parent.id,
        );
        const ParentIcon = parent.icon;
        return (
          <section key={parent.id}>
            {/* Section header */}
            <div className="mb-4 flex items-end justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    'grid h-9 w-9 place-items-center rounded-lg border bg-gradient-to-br',
                    parent.gradient,
                    'border-white/10',
                  )}
                  style={{ backgroundColor: 'rgba(255,255,255,0.04)' }}
                >
                  <ParentIcon className={cn('h-4 w-4', parent.textColor)} />
                </div>
                <div>
                  <p
                    className={cn(
                      'font-mono text-[10px] uppercase tracking-widest',
                      parent.textColor,
                    )}
                  >
                    {TEMPLATE_CATEGORIES.find((c) => c.id === parent.id)?.icon}{' '}
                    {parent.title}
                  </p>
                  <p className="font-body text-xs text-white/50">
                    {parent.blurb}
                  </p>
                </div>
              </div>
              <Link
                href={`/templates?cat=${parent.id}`}
                className="font-mono text-[10px] uppercase tracking-widest text-white/40 transition hover:text-white/70"
              >
                Xem tất cả →
              </Link>
            </div>

            {/* Sub-category grid */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {subs.map((s) => {
                const Icon = getSubIcon(s.icon);
                const count = counts[s.id] ?? 0;
                return (
                  <Link
                    key={s.id}
                    href={`/templates?sub=${s.id}`}
                    className="group relative flex flex-col gap-2 overflow-hidden rounded-lg border border-white/10 bg-slate-950/60 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-white/30 hover:bg-slate-900/80"
                  >
                    {/* Top edge accent */}
                    <div
                      className={cn(
                        'pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r',
                        parent.gradient,
                        'opacity-60 group-hover:opacity-100',
                      )}
                    />

                    <div className="flex items-start justify-between">
                      <div
                        className={cn(
                          'grid h-9 w-9 place-items-center rounded-md border',
                          'border-white/10 bg-white/5',
                        )}
                      >
                        <Icon className={cn('h-4 w-4', parent.textColor)} />
                      </div>
                      <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/50">
                        {count}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-display text-base font-medium text-white">
                        {s.label}
                      </h3>
                      <p className="mt-0.5 font-body text-xs leading-relaxed text-white/55">
                        {s.blurb}
                      </p>
                    </div>

                    <ArrowUpRight
                      className={cn(
                        'self-end text-white/30 transition-all duration-300',
                        'h-3.5 w-3.5 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white/70',
                      )}
                    />
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

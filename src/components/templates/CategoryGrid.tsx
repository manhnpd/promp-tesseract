import Link from 'next/link';
import {
  Megaphone,
  PenTool,
  Code2,
  Briefcase,
  Search,
  Headphones,
  type LucideIcon,
} from 'lucide-react';
import type { TemplateCategory } from '@/data/templates';
import { TEMPLATES } from '@/data/templates';
import { cn } from '@/lib/utils';

/**
 * Two-level /templates landing — a grid of category cards. Click
 * a card to drill into a category (handled by the parent route
 * reading `?cat=`).
 *
 * Each card has:
 *   - Top accent border (animated gradient on hover)
 *   - Icon (top-left)
 *   - Template count badge (top-right)
 *   - Eyebrow + title + 2-line blurb
 *   - 2-3 example tags at the bottom
 *   - Hover: lift + border glow + arrow nudge
 */

const CATEGORY_META: Array<{
  id: TemplateCategory;
  label: string;
  title: string;
  blurb: string;
  icon: LucideIcon;
  gradient: string;
  textColor: string;
  topAccent: string;
  exampleTags: string[];
}> = [
  {
    id: 'marketing',
    label: 'Marketing',
    title: 'Tiếp thị',
    blurb: 'Email chào hàng, Facebook ad, Twitter thread, case study SEO, webinar promo, bài PR.',
    icon: Megaphone,
    gradient: 'from-cyan-400 to-blue-500',
    textColor: 'text-cyan-300',
    topAccent: 'from-cyan-400/60 via-cyan-500/30 to-transparent',
    exampleTags: ['email', 'SEO', 'cold-outreach'],
  },
  {
    id: 'content',
    label: 'Content',
    title: 'Nội dung',
    blurb: 'Blog SEO, LinkedIn carousel, YouTube script, podcast show notes, Twitter thread, ebook chapter.',
    icon: PenTool,
    gradient: 'from-emerald-400 to-teal-500',
    textColor: 'text-emerald-300',
    topAccent: 'from-emerald-400/60 via-emerald-500/30 to-transparent',
    exampleTags: ['blog', 'youtube', 'linkedin'],
  },
  {
    id: 'engineering',
    label: 'Engineering',
    title: 'Kỹ thuật',
    blurb: 'Code review, PR description, bug report, ADR, refactor plan, blameless postmortem, SQL query explain.',
    icon: Code2,
    gradient: 'from-orange-400 to-amber-500',
    textColor: 'text-orange-300',
    topAccent: 'from-orange-400/60 via-orange-500/30 to-transparent',
    exampleTags: ['PR', 'refactor', 'ADR'],
  },
  {
    id: 'sales',
    label: 'Sales',
    title: 'Bán hàng',
    blurb: 'Cold call, demo script, follow-up sequence, proposal email, win-back, ROI calculator, objection handling.',
    icon: Briefcase,
    gradient: 'from-rose-400 to-red-500',
    textColor: 'text-rose-300',
    topAccent: 'from-rose-400/60 via-rose-500/30 to-transparent',
    exampleTags: ['cold-call', 'demo', 'objection'],
  },
  {
    id: 'research',
    label: 'Research',
    title: 'Nghiên cứu',
    blurb: 'User interview, JTBD analysis, market sizing, competitor matrix, usability test, survey analysis.',
    icon: Search,
    gradient: 'from-teal-400 to-cyan-500',
    textColor: 'text-teal-300',
    topAccent: 'from-teal-400/60 via-teal-500/30 to-transparent',
    exampleTags: ['persona', 'JTBD', 'survey'],
  },
  {
    id: 'support',
    label: 'Support',
    title: 'Hỗ trợ',
    blurb: 'Ticket reply, knowledge base, escalation email, feature request triage, SLA breach response, VoC report.',
    icon: Headphones,
    gradient: 'from-violet-400 to-purple-500',
    textColor: 'text-violet-300',
    topAccent: 'from-violet-400/60 via-violet-500/30 to-transparent',
    exampleTags: ['ticket', 'SLA', 'escalation'],
  },
];

function countByCategory(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of TEMPLATES) {
    counts[t.category] = (counts[t.category] ?? 0) + 1;
  }
  return counts;
}

export function CategoryGrid() {
  const counts = countByCategory();
  return (
    <div className="space-y-8">
      <header>
        <h2 className="font-serif text-3xl font-light tracking-tight text-white sm:text-4xl">
          Browse by category
        </h2>
        <p className="mt-2 text-sm text-white/60">
          Tìm prompt theo vai trò hoặc use case — bấm vào category để xem
          toàn bộ template.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CATEGORY_META.map((c) => {
          const count = counts[c.id] ?? 0;
          const Icon = c.icon;
          return (
            <Link
              key={c.id}
              href={`/templates?cat=${c.id}`}
              className={cn(
                'group relative flex flex-col gap-3 overflow-hidden rounded-2xl border border-white/10 bg-slate-950/60 p-5 transition-all duration-300',
                'hover:-translate-y-1 hover:border-white/30 hover:bg-slate-900/80',
                'hover:shadow-[0_8px_40px_-12px_rgba(139,92,246,0.5)]',
              )}
            >
              {/* Top accent bar (gradient on top edge) */}
              <div
                className={cn(
                  'absolute inset-x-0 top-0 h-1 bg-gradient-to-r',
                  c.topAccent,
                )}
              />
              {/* Hover: brighter glow line on the bottom edge */}
              <div
                className={cn(
                  'pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0 transition-opacity duration-300 group-hover:opacity-100',
                  'bg-gradient-to-r',
                  c.topAccent,
                )}
                style={{ filter: 'blur(2px)' }}
              />

              <div className="flex items-start justify-between">
                {/* Icon with category-tinted background */}
                <div
                  className={cn(
                    'grid h-10 w-10 place-items-center rounded-xl border bg-gradient-to-br',
                    c.gradient,
                    c.textColor.replace('text-', 'border-') + '/30',
                  )}
                  style={{ backgroundColor: 'rgba(255,255,255,0.04)' }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                {/* Count badge */}
                <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/60">
                  {count} prompts
                </span>
              </div>

              <div className="mt-1 flex-1">
                <p
                  className={cn(
                    'font-mono text-[10px] uppercase tracking-widest',
                    c.textColor,
                  )}
                >
                  {c.label}
                </p>
                <h3 className="mt-1 text-xl font-semibold text-white">{c.title}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-white/60">
                  {c.blurb}
                </p>
              </div>

              {/* Example tags at bottom */}
              <div className="mt-1 flex flex-wrap gap-1.5">
                {c.exampleTags.map((t) => (
                  <span
                    key={t}
                    className="rounded border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/60"
                  >
                    {t}
                  </span>
                ))}
              </div>

              {/* "Browse" hint bottom-right (visible on hover) */}
              <p
                className={cn(
                  'mt-1 font-mono text-[10px] uppercase tracking-widest',
                  'text-white/30',
                  'group-hover:text-white/60 transition-colors',
                )}
              >
                Browse →
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

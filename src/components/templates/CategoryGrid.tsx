import Link from 'next/link';
import {
  Megaphone,
  PenTool,
  Code2,
  Briefcase,
  Search,
  Headphones,
  ArrowUpRight,
  type LucideIcon,
} from 'lucide-react';
import type { TemplateCategory } from '@/data/templates';
import { TEMPLATES } from '@/data/templates';
import { cn } from '@/lib/utils';

/**
 * Each category is a distinct rectangular card — clear borders,
 * category-tinted background, big number + title + content + tags
 * + arrow. Hover: card lifts + colored border glow.
 *
 * Per-category gradient identity is consistent with the rest of
 * the modal: each category has its own color pair.
 */

const CATEGORY_META: Array<{
  id: TemplateCategory;
  label: string;
  title: string;
  blurb: string;
  icon: LucideIcon;
  borderColor: string;
  bgTint: string;
  iconBg: string;
  textColor: string;
  numColor: string;
  exampleTags: string[];
}> = [
  {
    id: 'marketing',
    label: 'Marketing',
    title: 'Tiếp thị',
    blurb: 'Email chào hàng, Facebook ad, Twitter thread, case study SEO, webinar promo, bài PR.',
    icon: Megaphone,
    borderColor: 'border-cyan-500/40 hover:border-cyan-400',
    bgTint: 'bg-cyan-500/[0.04] hover:bg-cyan-500/[0.08]',
    iconBg: 'bg-cyan-500/15 border-cyan-400/40',
    textColor: 'text-cyan-300',
    numColor: 'text-cyan-400',
    exampleTags: ['email', 'SEO', 'cold-outreach'],
  },
  {
    id: 'content',
    label: 'Content',
    title: 'Nội dung',
    blurb: 'Blog SEO, LinkedIn carousel, YouTube script, podcast show notes, Twitter thread, ebook chapter.',
    icon: PenTool,
    borderColor: 'border-emerald-500/40 hover:border-emerald-400',
    bgTint: 'bg-emerald-500/[0.04] hover:bg-emerald-500/[0.08]',
    iconBg: 'bg-emerald-500/15 border-emerald-400/40',
    textColor: 'text-emerald-300',
    numColor: 'text-emerald-400',
    exampleTags: ['blog', 'youtube', 'linkedin'],
  },
  {
    id: 'engineering',
    label: 'Engineering',
    title: 'Kỹ thuật',
    blurb: 'Code review, PR description, bug report, ADR, refactor plan, blameless postmortem, SQL query explain.',
    icon: Code2,
    borderColor: 'border-orange-500/40 hover:border-orange-400',
    bgTint: 'bg-orange-500/[0.04] hover:bg-orange-500/[0.08]',
    iconBg: 'bg-orange-500/15 border-orange-400/40',
    textColor: 'text-orange-300',
    numColor: 'text-orange-400',
    exampleTags: ['PR', 'refactor', 'ADR'],
  },
  {
    id: 'sales',
    label: 'Sales',
    title: 'Bán hàng',
    blurb: 'Cold call, demo script, follow-up sequence, proposal email, win-back, ROI calculator, objection handling.',
    icon: Briefcase,
    borderColor: 'border-rose-500/40 hover:border-rose-400',
    bgTint: 'bg-rose-500/[0.04] hover:bg-rose-500/[0.08]',
    iconBg: 'bg-rose-500/15 border-rose-400/40',
    textColor: 'text-rose-300',
    numColor: 'text-rose-400',
    exampleTags: ['cold-call', 'demo', 'objection'],
  },
  {
    id: 'research',
    label: 'Research',
    title: 'Nghiên cứu',
    blurb: 'User interview, JTBD analysis, market sizing, competitor matrix, usability test, survey analysis.',
    icon: Search,
    borderColor: 'border-teal-500/40 hover:border-teal-400',
    bgTint: 'bg-teal-500/[0.04] hover:bg-teal-500/[0.08]',
    iconBg: 'bg-teal-500/15 border-teal-400/40',
    textColor: 'text-teal-300',
    numColor: 'text-teal-400',
    exampleTags: ['persona', 'JTBD', 'survey'],
  },
  {
    id: 'support',
    label: 'Support',
    title: 'Hỗ trợ',
    blurb: 'Ticket reply, knowledge base, escalation email, feature request triage, SLA breach response, VoC report.',
    icon: Headphones,
    borderColor: 'border-violet-500/40 hover:border-violet-400',
    bgTint: 'bg-violet-500/[0.04] hover:bg-violet-500/[0.08]',
    iconBg: 'bg-violet-500/15 border-violet-400/40',
    textColor: 'text-violet-300',
    numColor: 'text-violet-400',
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
    <div className="space-y-6">
      <header>
        <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
          Thư viện
        </p>
        <h2 className="mt-2 font-display text-4xl font-light tracking-tight text-white sm:text-5xl">
          Browse by category
        </h2>
        <p className="mt-3 max-w-2xl font-body text-sm leading-relaxed text-white/60">
          Tìm prompt theo vai trò hoặc use case — bấm vào category để xem
          toàn bộ template đã được editorial team tuyển chọn.
        </p>
      </header>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
        {CATEGORY_META.map((c, i) => {
          const count = counts[c.id] ?? 0;
          const Icon = c.icon;
          const num = String(i + 1).padStart(2, '0');
          return (
            <Link
              key={c.id}
              href={`/templates?cat=${c.id}`}
              className={cn(
                'group relative flex flex-col gap-4 overflow-hidden rounded-xl border-2 p-6 transition-all duration-300',
                'hover:-translate-y-1',
                c.borderColor,
                c.bgTint,
              )}
            >
              {/* Top edge accent bar (category color) */}
              <div
                className={cn(
                  'pointer-events-none absolute inset-x-0 top-0 h-1 transition-opacity duration-300',
                  c.textColor.replace('text-', 'bg-'),
                  'opacity-60 group-hover:opacity-100',
                )}
              />
              {/* Hover glow — top inset shadow on hover */}
              <div
                className={cn(
                  'pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-300 group-hover:opacity-100',
                  c.textColor.replace('text-', 'bg-'),
                  'mix-blend-overlay',
                )}
                style={{ filter: 'blur(20px)' }}
              />

              {/* Top row: number + icon + arrow */}
              <div className="flex items-start justify-between">
                <span
                  className={cn(
                    'font-display text-4xl font-light leading-none tabular-nums',
                    c.numColor,
                  )}
                >
                  {num}
                </span>
                <div
                  className={cn(
                    'grid h-12 w-12 place-items-center rounded-lg border-2',
                    c.iconBg,
                  )}
                >
                  <Icon className={cn('h-5 w-5', c.textColor)} />
                </div>
              </div>

              {/* Eyebrow + title */}
              <div>
                <p
                  className={cn(
                    'font-mono text-[10px] uppercase tracking-widest',
                    c.textColor,
                  )}
                >
                  {c.label}
                </p>
                <h3 className="mt-1 font-display text-2xl font-light tracking-tight text-white">
                  {c.title}
                </h3>
              </div>

              {/* Blurb */}
              <p className="font-body text-sm leading-relaxed text-white/70">
                {c.blurb}
              </p>

              {/* Tags */}
              <div className="flex flex-wrap gap-1.5">
                {c.exampleTags.map((t) => (
                  <span
                    key={t}
                    className="rounded border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/60"
                  >
                    {t}
                  </span>
                ))}
              </div>

              {/* Bottom row: count + arrow nudge */}
              <div className="mt-auto flex items-center justify-between border-t border-white/5 pt-3">
                <span
                  className={cn(
                    'font-mono text-[10px] uppercase tracking-widest',
                    c.textColor,
                  )}
                >
                  {count} prompts
                </span>
                <ArrowUpRight
                  className={cn(
                    'h-4 w-4 text-white/40 transition-all duration-300',
                    'group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white',
                  )}
                />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

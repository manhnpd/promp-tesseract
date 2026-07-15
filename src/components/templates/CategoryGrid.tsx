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
 * Editorial-list layout for the category index. Each category is a
 * wide row with:
 *   - Large 01-06 number in display serif
 *   - Category name + title (display serif, big)
 *   - Description + example tags (body sans)
 *   - Count badge + arrow on the right
 *
 * Single column (full-width rows) rather than the previous 3x2 grid.
 * Hover: background tint + arrow nudges right + number color shift.
 */

const CATEGORY_META: Array<{
  id: TemplateCategory;
  label: string;
  title: string;
  blurb: string;
  icon: LucideIcon;
  textColor: string;
  exampleTags: string[];
}> = [
  {
    id: 'marketing',
    label: 'Marketing',
    title: 'Tiếp thị',
    blurb: 'Email chào hàng, Facebook ad, Twitter thread, case study SEO, webinar promo, bài PR.',
    icon: Megaphone,
    textColor: 'text-cyan-300',
    exampleTags: ['email', 'SEO', 'cold-outreach'],
  },
  {
    id: 'content',
    label: 'Content',
    title: 'Nội dung',
    blurb: 'Blog SEO, LinkedIn carousel, YouTube script, podcast show notes, Twitter thread, ebook chapter.',
    icon: PenTool,
    textColor: 'text-emerald-300',
    exampleTags: ['blog', 'youtube', 'linkedin'],
  },
  {
    id: 'engineering',
    label: 'Engineering',
    title: 'Kỹ thuật',
    blurb: 'Code review, PR description, bug report, ADR, refactor plan, blameless postmortem, SQL query explain.',
    icon: Code2,
    textColor: 'text-orange-300',
    exampleTags: ['PR', 'refactor', 'ADR'],
  },
  {
    id: 'sales',
    label: 'Sales',
    title: 'Bán hàng',
    blurb: 'Cold call, demo script, follow-up sequence, proposal email, win-back, ROI calculator, objection handling.',
    icon: Briefcase,
    textColor: 'text-rose-300',
    exampleTags: ['cold-call', 'demo', 'objection'],
  },
  {
    id: 'research',
    label: 'Research',
    title: 'Nghiên cứu',
    blurb: 'User interview, JTBD analysis, market sizing, competitor matrix, usability test, survey analysis.',
    icon: Search,
    textColor: 'text-teal-300',
    exampleTags: ['persona', 'JTBD', 'survey'],
  },
  {
    id: 'support',
    label: 'Support',
    title: 'Hỗ trợ',
    blurb: 'Ticket reply, knowledge base, escalation email, feature request triage, SLA breach response, VoC report.',
    icon: Headphones,
    textColor: 'text-violet-300',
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
      <header className="border-b border-white/10 pb-8">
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

      <ol className="divide-y divide-white/10">
        {CATEGORY_META.map((c, i) => {
          const count = counts[c.id] ?? 0;
          const Icon = c.icon;
          const num = String(i + 1).padStart(2, '0');
          return (
            <li key={c.id}>
              <Link
                href={`/templates?cat=${c.id}`}
                className={cn(
                  'group relative grid grid-cols-[auto_1fr_auto] items-start gap-6 px-3 py-8 transition-colors duration-300',
                  'hover:bg-white/[0.02]',
                )}
              >
                {/* Big number on the left — display serif, color shift on hover */}
                <span
                  className={cn(
                    'font-display text-5xl font-light leading-none tabular-nums transition-colors duration-300',
                    'text-white/15 group-hover:text-white/30',
                    c.textColor.replace('text-', 'group-hover:text-'),
                  )}
                >
                  {num}
                </span>

                {/* Center: label + title + blurb + tags */}
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Icon
                      className={cn(
                        'h-3.5 w-3.5 shrink-0',
                        c.textColor,
                      )}
                    />
                    <p
                      className={cn(
                        'font-mono text-[10px] uppercase tracking-widest',
                        c.textColor,
                      )}
                    >
                      {c.label}
                    </p>
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-light tracking-tight text-white sm:text-3xl">
                    {c.title}
                  </h3>
                  <p className="mt-1 max-w-xl font-body text-sm leading-relaxed text-white/60">
                    {c.blurb}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {c.exampleTags.map((t) => (
                      <span
                        key={t}
                        className="rounded border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/60"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Right: count badge + arrow */}
                <div className="flex flex-col items-end gap-2 pt-1">
                  <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/60">
                    {count} prompts
                  </span>
                  <ArrowUpRight
                    className={cn(
                      'h-4 w-4 text-white/40 transition-all duration-300',
                      'group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5',
                    )}
                  />
                </div>

                {/* Hairline that appears on hover (left side) */}
                <span
                  className={cn(
                    'pointer-events-none absolute left-0 top-0 h-full w-px opacity-0 transition-opacity duration-300 group-hover:opacity-100',
                    c.textColor.replace('text-', 'bg-'),
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

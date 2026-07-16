import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  Code2,
  Crown,
  Hash,
  ShieldCheck,
  Timer,
  X,
} from 'lucide-react';
import type { Template } from '@/data/templates';
import type { TemplateAuthState } from './TemplateHeader';

export interface TemplateStats {
  tokens: number;
  variables: number;
  characters: number;
  testedWith: Array<{ name: string; available: boolean }>;
}

interface TemplateCTASidebarProps {
  template: Template;
  stats: TemplateStats;
  authState: TemplateAuthState;
}

export function TemplateCTASidebar({ template, stats, authState }: TemplateCTASidebarProps) {
  const isPro = authState === 'pro';

  return (
    <aside
      className="border-t border-white/10 bg-slate-950/40 px-6 py-10 lg:sticky lg:top-[57px] lg:h-[calc(100vh-57px)] lg:overflow-y-auto lg:border-l lg:border-t-0"
      style={{ transform: 'translateZ(15px)' }}
    >
      <div className="space-y-7 text-sm">
        <SidebarSection title="Thông số">
          <dl className="space-y-2.5 text-xs">
            <SidebarRow icon={Hash} label="Tokens" value={String(stats.tokens)} />
            <SidebarRow icon={Code2} label="Variables" value={String(stats.variables)} />
            <SidebarRow
              icon={Timer}
              label="Generation"
              value={`~${Math.max(8, Math.round(stats.tokens / 60))}s`}
            />
          </dl>
        </SidebarSection>

        <SidebarSection title="Test với">
          <ul className="space-y-1.5 text-xs">
            {stats.testedWith.map((model) => (
              <li key={model.name} className="flex items-center gap-2 text-white/80">
                {model.available ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <X className="h-3.5 w-3.5 text-rose-400" />
                )}
                <span className={model.available ? '' : 'text-white/40 line-through'}>
                  {model.name}
                </span>
              </li>
            ))}
          </ul>
        </SidebarSection>

        {template.tags.length > 0 ? (
          <SidebarSection title="Tags">
            <div className="flex flex-wrap gap-1">
              {template.tags.slice(0, 8).map((tag) => (
                <Link
                  key={tag}
                  href={`/templates?tag=${encodeURIComponent(tag)}`}
                  className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/60 transition hover:border-white/30 hover:bg-white/10 hover:text-white"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          </SidebarSection>
        ) : null}

        {!isPro ? (
          <SidebarSection title="Pro">
            <div className="relative overflow-hidden rounded-md border border-white/15 bg-white/5 p-3">
              <p className="relative text-xs leading-relaxed text-white/70">
                Templates chỉ dành cho gói <strong>PRO</strong>. Nâng cấp để mở khoá.
              </p>
              <Link
                href="/pricing"
                className="group relative mt-3 inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-slate-900 transition hover:scale-[1.02] active:scale-95"
                style={{
                  backgroundImage:
                    'linear-gradient(135deg, #ec4899, #f59e0b, #10b981, #06b6d4, #8b5cf6, #ec4899)',
                  backgroundSize: '200% 200%',
                  animation: 'gradientShift 4s linear infinite',
                  boxShadow: '0 4px 20px -4px rgba(139,92,246,0.4)',
                }}
              >
                <Crown className="h-3 w-3" />
                Nâng cấp
                <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </SidebarSection>
        ) : (
          <SidebarSection title="Pro member">
            <p className="rounded-md border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-200">
              Bạn có thể dùng template này. Click <strong>Dùng ngay</strong> ở trên.
            </p>
          </SidebarSection>
        )}

        <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-white/40">
          <ShieldCheck className="h-3 w-3 text-emerald-400/70" />
          Battle-tested
        </p>
      </div>
    </aside>
  );
}

function SidebarSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">{title}</p>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function SidebarRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <dt className="flex items-center gap-1.5 text-white/60">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </dt>
      <dd className="font-mono text-white tabular-nums">{value}</dd>
    </div>
  );
}

'use client';

import { useT } from '@/lib/i18n';
import { Code2, Megaphone, Mail } from 'lucide-react';
import type { ComponentType } from 'react';

const USECASE_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  marketing: Megaphone,
  email: Mail,
  dev: Code2,
};

function HowItWorks() {
  const { t } = useT();
  const steps = [
    { n: '01', titleKey: 'how.step1.title', descKey: 'how.step1.desc' },
    { n: '02', titleKey: 'how.step2.title', descKey: 'how.step2.desc' },
    { n: '03', titleKey: 'how.step3.title', descKey: 'how.step3.desc' },
  ];
  const usecases = [
    {
      id: 'marketing',
      roleKey: 'how.usecase.marketing.role',
      titleKey: 'how.usecase.marketing.title',
      beforeKey: 'how.usecase.marketing.before',
      afterKey: 'how.usecase.marketing.after',
    },
    {
      id: 'email',
      roleKey: 'how.usecase.email.role',
      titleKey: 'how.usecase.email.title',
      beforeKey: 'how.usecase.email.before',
      afterKey: 'how.usecase.email.after',
    },
    {
      id: 'dev',
      roleKey: 'how.usecase.dev.role',
      titleKey: 'how.usecase.dev.title',
      beforeKey: 'how.usecase.dev.before',
      afterKey: 'how.usecase.dev.after',
    },
  ];
  return (
    <section id="how" className="border-b border-border/40 bg-secondary/30">
      <div className="mx-auto max-w-6xl px-4 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {t('how.title')}
          </h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {steps.map(({ n, titleKey, descKey }) => (
            <div key={n} className="glass glass-tint-soft relative rounded-2xl p-6">
              <span className="text-5xl font-bold text-primary/20">{n}</span>
              <h3 className="mt-3 font-semibold">{t(titleKey)}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(descKey)}</p>
            </div>
          ))}
        </div>

        {/* Real before/after examples (M4) */}
        <div className="mt-16">
          <div className="mx-auto max-w-2xl text-center">
            <h3 className="text-xl font-semibold sm:text-2xl">
              Xem ví dụ thật — 3 ngành nghề
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Paste 1 dòng, nhận lại prompt production-ready.
            </p>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {usecases.map((u) => {
              const Icon = USECASE_ICONS[u.id] ?? Megaphone;
              return (
                <div
                  key={u.id}
                  className="glass glass-tint-soft relative rounded-2xl p-6"
                >
                  <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    <Icon className="h-4 w-4 text-primary" />
                    {t(u.roleKey)}
                  </div>
                  <h4 className="mt-3 font-semibold">{t(u.titleKey)}</h4>
                  <div className="mt-4 space-y-3 text-sm">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Trước
                      </div>
                      <div className="mt-1 rounded-lg border border-rose-500/30 bg-rose-500/5 px-3 py-2 font-mono text-xs text-rose-700 dark:text-rose-300">
                        {t(u.beforeKey)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Sau
                      </div>
                      <div className="mt-1 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                        {t(u.afterKey)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export { HowItWorks };
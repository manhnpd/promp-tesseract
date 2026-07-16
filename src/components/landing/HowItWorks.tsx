'use client';

import { useT } from '@/lib/i18n';

function HowItWorks() {
  const { t } = useT();
  const steps = [
    { n: '01', titleKey: 'how.step1.title', descKey: 'how.step1.desc' },
    { n: '02', titleKey: 'how.step2.title', descKey: 'how.step2.desc' },
    { n: '03', titleKey: 'how.step3.title', descKey: 'how.step3.desc' },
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
      </div>
    </section>
  );
}

export { HowItWorks };

'use client';

import {
  Wand2,
  GitCompareArrows,
  GraduationCap,
  Layers,
  ShieldCheck,
  Languages,
} from 'lucide-react';
import { useT } from '@/lib/i18n';

function Features() {
  const { t } = useT();
  const items = [
    { icon: Wand2, titleKey: 'features.frameworks.title', descKey: 'features.frameworks.desc' },
    { icon: GitCompareArrows, titleKey: 'features.scoring.title', descKey: 'features.scoring.desc' },
    { icon: GraduationCap, titleKey: 'features.bilingual.title', descKey: 'features.bilingual.desc' },
    { icon: Layers, titleKey: 'features.test.title', descKey: 'features.test.desc' },
    { icon: Languages, titleKey: 'features.bilingual.title', descKey: 'features.bilingual.desc' },
    { icon: ShieldCheck, titleKey: 'features.scoring.title', descKey: 'features.scoring.desc' },
  ];
  return (
    <section id="features" className="border-b border-border/40">
      <div className="mx-auto max-w-6xl px-4 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {t('features.title')}
          </h2>
          <p className="mt-3 text-muted-foreground">
            {t('features.subtitle')}
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ icon: Icon, titleKey, descKey }) => (
            <div
              key={titleKey + descKey}
              className="glass glass-tint-soft group rounded-2xl p-6 transition hover:border-primary/40 hover:shadow-lg"
            >
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-semibold">{t(titleKey)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{t(descKey)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export { Features };

'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the profile / preferences / danger-
 * zone settings form.
 *
 * SettingsForm is 172 lines with theme picker, language picker, the
 * localStorage integration, the account deletion confirm flow, and
 * 3 lucide-react icons. It ships in the "Hồ sơ" tab on /settings —
 * the default landing tab, so most visitors *do* pay for it. Even so,
 * lifting it from the page's initial chunk means the SettingsTabs
 * chrome + the /settings header render before SettingsForm
 * downloads, and the Danger Zone modal references can stay in this
 * lazy chunk rather than the page chunk.
 *
 * The wrapping page renders SettingsTabs via `nextDynamic` — both
 * using the same alias keeps the bundle consistent. This is a
 * `'use client'` file, so there's no shadow trap.
 */
const SettingsForm = nextDynamic(
  () =>
    import('@/components/settings/SettingsForm').then((m) => m.SettingsForm),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-6">
        <div className="h-40 animate-pulse rounded-lg border border-border bg-secondary/30" />
        <div className="h-64 animate-pulse rounded-lg border border-border bg-secondary/30" />
        <div className="h-24 animate-pulse rounded-lg border border-border bg-secondary/30" />
      </div>
    ),
  },
);

type Props = ComponentProps<typeof SettingsForm>;

export function SettingsFormLazy(props: Props) {
  return <SettingsForm {...props} />;
}

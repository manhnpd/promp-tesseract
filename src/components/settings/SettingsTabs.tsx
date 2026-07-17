'use client';

/**
 * S3: Tabbed container for /settings. The existing /settings page renders
 * the same components that lived in the single-scroll layout — UsageStats,
 * PlanCard, ApiKeyManager, SettingsForm — just inside tabs. No behavioral
 * changes, no new features.
 *
 * Tabs:
 *   - Hồ sơ     — SettingsForm (profile + theme + language + privacy + danger zone)
 *   - Sử dụng   — UsageStats (server component, rendered with `userId`)
 *   - Gói       — PlanCard
 *   - API Keys  — ApiKeyManager
 *
 * Usage URL hash sync: ?tab=profile|usage|plan|api so a deep link lands on
 * the right panel. Stored in localStorage as a fallback for navigation
 * persistence within a session.
 */

import { useCallback, useEffect, useState } from 'react';
import { User, Activity, Crown, Key } from 'lucide-react';
import { Tabs, TabPanel } from '@/components/ui/Tabs';

interface Props {
  profile: React.ReactNode;
  usage: React.ReactNode;
  plan: React.ReactNode;
  apiKeys: React.ReactNode;
}

const TAB_KEYS = ['profile', 'usage', 'plan', 'api'] as const;
type TabKey = (typeof TAB_KEYS)[number];

const TAB_ITEMS = [
  { value: 'profile', label: 'Hồ sơ', icon: <User className="h-4 w-4" /> },
  { value: 'usage', label: 'Sử dụng', icon: <Activity className="h-4 w-4" /> },
  { value: 'plan', label: 'Gói', icon: <Crown className="h-4 w-4" /> },
  { value: 'api', label: 'API Keys', icon: <Key className="h-4 w-4" /> },
] as const;

function isTabKey(v: string | null): v is TabKey {
  return !!v && (TAB_KEYS as readonly string[]).includes(v);
}

export function SettingsTabs({ profile, usage, plan, apiKeys }: Props) {
  const [tab, setTab] = useState<TabKey>('profile');

  // Hydrate from URL hash / query on mount so deep links work, then keep
  // the tab in sync with the URL.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('tab');
    const fromHash = window.location.hash.replace(/^#/, '');
    const candidate = fromQuery ?? fromHash ?? null;
    if (isTabKey(candidate)) setTab(candidate);
  }, []);

  const onChange = useCallback((next: string) => {
    if (!isTabKey(next)) return;
    setTab(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  return (
    <div className="mt-6">
      <Tabs
        value={tab}
        onChange={onChange}
        items={TAB_ITEMS.map((t) => ({ value: t.value, label: t.label, icon: t.icon }))}
        ariaLabel="Cài đặt"
      />

      <TabPanel value="profile" activeValue={tab}>
        {profile}
      </TabPanel>
      <TabPanel value="usage" activeValue={tab}>
        {usage}
      </TabPanel>
      <TabPanel value="plan" activeValue={tab}>
        {plan}
      </TabPanel>
      <TabPanel value="api" activeValue={tab}>
        {apiKeys}
      </TabPanel>
    </div>
  );
}

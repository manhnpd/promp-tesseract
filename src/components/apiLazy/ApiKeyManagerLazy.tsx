'use client';

import nextDynamic from 'next/dynamic';

/**
 * Client-only lazy boundary for the API key manager.
 *
 * ApiKeyManager is 180 lines with useEffect polling + clipboard +
 * 6 lucide-react icons + the Card/Button primitives. On /settings it
 * lives in the "API Keys" tab. Lifting it from the page's initial
 * bundle means the profile tab (the most common landing tab) doesn't
 * pay for its dependencies.
 *
 * The wrapping page renders SettingsTabs via `nextDynamic` — both
 * using the same alias keeps the bundle consistent. Since this is a
 * `'use client'` file, there's no shadow trap.
 */
const ApiKeyManager = nextDynamic(
  () =>
    import('@/components/api/ApiKeyManager').then((m) => m.ApiKeyManager),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3">
        <div className="h-4 w-32 animate-pulse rounded bg-secondary/40" />
        <div className="h-12 animate-pulse rounded-lg bg-secondary/30" />
        <div className="h-10 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

export function ApiKeyManagerLazy() {
  return <ApiKeyManager />;
}

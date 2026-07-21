export type UseAction = 'view' | 'use' | 'copy';

/**
 * Send a template event to the analytics API without pulling the server DB
 * helpers into a client component bundle.
 */
export function trackUse(
  templateId: string,
  action: UseAction,
  userId?: number,
): void {
  if (typeof window === 'undefined') return;
  try {
    void fetch(`/api/templates/${encodeURIComponent(templateId)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, userId }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* ignore — best-effort telemetry */
  }
}

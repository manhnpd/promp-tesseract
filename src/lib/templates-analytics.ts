/**
 * Client-side fire-and-forget template telemetry.
 *
 * Sends a `use` event to /api/templates/[id]/track. Safe to call
 * from React effects — never awaits and never blocks UI.
 *
 * Server-only DB functions live in `templates-analytics.server.ts`.
 */
export type UseAction = 'view' | 'use' | 'copy';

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
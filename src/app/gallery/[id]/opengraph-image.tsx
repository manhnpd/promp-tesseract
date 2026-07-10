import { ImageResponse } from 'next/og';
import { dataGetPrompt } from '@/lib/data';

// Phase 3: we use `nodejs` runtime (not edge) because dataGetListing pulls in
// the libSQL DB client which uses node:fs/node:path. Edge runtime doesn't
// support those Node APIs. nodejs gives us ~250-500ms response time which
// is acceptable for a one-off OG image render.
export const runtime = 'nodejs';
export const alt = 'Prompt Optimizer · Gallery';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
// Cache for 1 day; revalidate hourly in dev
export const revalidate = 86400;

const GRADIENTS: Array<{ from: string; via: string; to: string }> = [
  { from: '#7c3aed', via: '#a855f7', to: '#ec4899' },
  { from: '#0ea5e9', via: '#3b82f6', to: '#6366f1' },
  { from: '#10b981', via: '#14b8a6', to: '#06b6d4' },
  { from: '#f59e0b', via: '#f97316', to: '#ef4444' },
  { from: '#ec4899', via: '#d946ef', to: '#8b5cf6' },
  { from: '#06b6d4', via: '#0ea5e9', to: '#3b82f6' },
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n).trimEnd() + '…' : s;
}

/**
 * OG image for a public gallery prompt. Picked up automatically by
 * Twitter/LinkedIn/Slack/Facebook when sharing /gallery/[id].
 */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const prompt = isFinite(id) ? await dataGetPrompt(id, false) : null;

  // Fallback if prompt not found
  const title = prompt
    ? truncate((prompt.enhanced ?? prompt.original ?? '').split('\n')[0], 120)
    : 'Prompt · Prompt Optimizer';
  const tagline = prompt?.framework
    ? `Framework: ${prompt.framework.toUpperCase()}`
    : 'AI-optimized prompt';
  const quality = (() => {
    if (!prompt?.quality) return null;
    const vals = Object.values(prompt.quality).filter((v) => typeof v === 'number') as number[];
    if (vals.length === 0) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  })();

  const idx = hash((await params).id) % GRADIENTS.length;
  const g = GRADIENTS[idx];
  const gradient = `linear-gradient(135deg, ${g.from} 0%, ${g.via} 50%, ${g.to} 100%)`;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: gradient,
          color: 'white',
          padding: '60px 80px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Decorative grain */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(circle at 20% 25%, rgba(255,255,255,0.35) 0%, transparent 35%), radial-gradient(circle at 80% 75%, rgba(0,0,0,0.3) 0%, transparent 40%)',
            display: 'flex',
          }}
        />

        {/* Brand badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 28, fontWeight: 600 }}>
          <span style={{ display: 'flex', width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>
            ✨
          </span>
          Prompt Optimizer
        </div>

        {/* Main title */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            marginTop: 80,
            flex: 1,
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              fontSize: 18,
              opacity: 0.85,
              textTransform: 'uppercase',
              letterSpacing: 2,
              fontWeight: 600,
              marginBottom: 16,
            }}
          >
            {tagline}
          </div>
          <div
            style={{
              fontSize: 64,
              fontWeight: 700,
              lineHeight: 1.15,
              textShadow: '0 2px 8px rgba(0,0,0,0.25)',
              maxWidth: 1040,
            }}
          >
            {title}
          </div>
        </div>

        {/* Footer row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 60,
            fontSize: 24,
            opacity: 0.9,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>👁</span>
            <span style={{ fontWeight: 600 }}>{prompt?.view_count ?? 0}</span>
            <span style={{ opacity: 0.7 }}>lượt xem</span>
          </div>
          {quality !== null ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'rgba(255,255,255,0.2)',
                padding: '8px 16px',
                borderRadius: 999,
                fontWeight: 700,
              }}
            >
              ⭐ {quality}/100 quality
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              promptoptimizer.app
            </div>
          )}
        </div>
      </div>
    ),
    { ...size },
  );
}
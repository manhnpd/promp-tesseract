/**
 * Gallery Thumbnail — CSS gradient + first-line text overlay.
 *
 * Phase 1 of the thumbnail rollout (per roadmap §Phase 2). Phase 2 will
 * upgrade high-engagement listings to server-rendered `next/og` OG cards
 * at /gallery/[id]/opengraph-image.tsx.
 *
 * Derives a stable gradient from the prompt id (deterministic, server-
 * safe). Overlays the first line of the enhanced prompt.
 */

interface Props {
  id: number | string;
  firstLine: string;
  className?: string;
}

// 6 curated palettes — predictable, accessible contrast in both modes.
const GRADIENTS: Array<{ from: string; via: string; to: string }> = [
  { from: '#7c3aed', via: '#a855f7', to: '#ec4899' }, // purple → pink
  { from: '#0ea5e9', via: '#3b82f6', to: '#6366f1' }, // sky → indigo
  { from: '#10b981', via: '#14b8a6', to: '#06b6d4' }, // emerald → cyan
  { from: '#f59e0b', via: '#f97316', to: '#ef4444' }, // amber → red
  { from: '#ec4899', via: '#d946ef', to: '#8b5cf6' }, // pink → violet
  { from: '#06b6d4', via: '#0ea5e9', to: '#3b82f6' }, // cyan → blue
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function Thumbnail({ id, firstLine, className }: Props) {
  const idx = hash(String(id)) % GRADIENTS.length;
  const g = GRADIENTS[idx];
  const gradient = `linear-gradient(135deg, ${g.from} 0%, ${g.via} 50%, ${g.to} 100%)`;

  return (
    <div
      className={
        'relative aspect-[16/9] w-full overflow-hidden rounded-lg ' + (className ?? '')
      }
      style={{ background: gradient }}
      aria-hidden={firstLine ? undefined : true}
    >
      {/* Decorative grain */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25 mix-blend-overlay"
        style={{
          backgroundImage:
            "radial-gradient(circle at 25% 25%, rgba(255,255,255,0.4) 0%, transparent 35%), radial-gradient(circle at 75% 75%, rgba(0,0,0,0.3) 0%, transparent 40%)",
        }}
      />
      {/* First-line text overlay */}
      {firstLine ? (
        <div className="absolute inset-x-3 bottom-3 line-clamp-2 text-xs font-semibold leading-snug text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
          {firstLine}
        </div>
      ) : null}
    </div>
  );
}
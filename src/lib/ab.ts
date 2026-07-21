/**
 * A/B test helpers — variant assignment + exposure logging.
 *
 * Phase 3 of the UX roadmap. Per-variant decision matrix:
 *   A — Hero with demo input     (Bấm vào ô input để trải nghiệm)
 *   B — Hero with 3 sample CTAs   (Bấm 1 trong 3 mẫu → autorun)
 *   C — Hero with quality showcase (Hiển thị quality score để tạo trust)
 *
 * Persistence: `ab_landing` cookie set in proxy.ts (server-side, no
 * flicker). Exposure logged to audit_log via POST /api/ab/exposure.
 */

export const AB_COOKIE = 'ab_landing';
export const AB_VARIANTS = ['A', 'B', 'C'] as const;
export type AbVariant = (typeof AB_VARIANTS)[number];

/** Pure random variant assignment (cryptographically weak — fine for UI split). */
export function pickRandomVariant(): AbVariant {
  const idx = Math.floor(Math.random() * AB_VARIANTS.length);
  return AB_VARIANTS[idx];
}

export function isAbVariant(v: string | null | undefined): v is AbVariant {
  return !!v && (AB_VARIANTS as readonly string[]).includes(v);
}
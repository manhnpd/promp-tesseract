/**
 * Small server-only helpers for the new Template metadata fields
 * (difficulty stars, language flag).
 *
 * Imported by TemplateDetailModal (client) — no server-only deps here.
 */
import type { Template } from '@/data/templates';

export type Difficulty = Template['difficulty'];
export type Language = Template['language'];

/**
 * Render a difficulty rating as "★" x n + "☆" x (5-n). Always 5 glyphs
 * wide so it doesn't shift layout.
 */
export function getDifficultyStars(n: Difficulty): string {
  const filled = '★'.repeat(Math.max(0, Math.min(5, n)));
  const empty = '☆'.repeat(Math.max(0, 5 - n));
  return filled + empty;
}

/**
 * Map language code to a short flag / globe glyph for inline rendering.
 */
export function getLanguageFlag(lang: Language): string {
  switch (lang) {
    case 'vi':
      return '🇻🇳';
    case 'en':
      return '🇬🇧';
    case 'both':
      return '🌐';
    default:
      return '🌐';
  }
}

/**
 * Human-readable language label (used as `title` / `aria-label`).
 */
export function getLanguageLabel(lang: Language): string {
  switch (lang) {
    case 'vi':
      return 'Tiếng Việt';
    case 'en':
      return 'English';
    case 'both':
      return 'Song ngữ';
    default:
      return 'Unknown';
  }
}
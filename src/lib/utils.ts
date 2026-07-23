import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Combine Tailwind class names with smart conflict resolution.
 *
 * This pulls in `tailwind-merge` (~13 kB). Use it only when you must
 * resolve conflicting Tailwind utilities (e.g. `cn('p-2', isOpen && 'p-4')`).
 * For plain concatenation (e.g. `cn('block', 'h-9')` with no conflicts),
 * prefer `cnLite` so the layout chunk stays small.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Rough token estimator (1 token ≈ 4 chars in English, ~2 chars in Vietnamese) */
export function estimateTokens(text: string, language: 'vi' | 'en' = 'en'): number {
  const divisor = language === 'vi' ? 2.5 : 4;
  return Math.ceil(text.length / divisor);
}

/** Truncate text to a max length with ellipsis */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 1) + '…';
}

/** Hash a string for caching keys (browser-safe) */
export async function hashString(input: string): Promise<string> {
  if (typeof window === 'undefined') {
    // Node.js server-side: use crypto
    const { createHash } = await import('crypto');
    return createHash('sha256').update(input).digest('hex').slice(0, 32);
  }
  // Browser: use SubtleCrypto
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

/** Sleep helper */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Format a date as a relative time string (Vietnamese).
 *
 * NOTE: This is a one-shot snapshot. For live-updating timestamps in UI,
 * use the `<RelativeTime />` component which auto-re-renders.
 */
export function timeAgo(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const seconds = Math.floor((Date.now() - d.getTime()) / 1000);
  if (seconds < 60) return seconds < 5 ? 'vừa xong' : `${seconds} giây trước`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return d.toLocaleDateString('vi-VN');
}

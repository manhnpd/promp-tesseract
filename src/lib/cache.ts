/**
 * Lightweight in-memory cache for repeated enhancements.
 * In production you'd want to back this with Redis; this keeps the app
 * self-contained and prevents accidental double-billing on refreshes.
 */

import { hashString } from './utils';
import type { EnhanceResponse } from './types';

interface CacheEntry {
  value: EnhanceResponse;
  expiresAt: number;
}

const store = new Map<string, CacheEntry>();
const TTL_MS = 1000 * 60 * 60 * 24; // 24h

/** Cache key = sha256(normalized-prompt + model + framework + granularity + language) */
export async function cacheKey(parts: {
  prompt: string;
  model: string;
  framework: string;
  granularity: string;
  language: string;
  outputFormat: string;
  persona: string;
}): Promise<string> {
  const normalized = parts.prompt.trim().toLowerCase();
  const seed = [normalized, parts.model, parts.framework, parts.granularity, parts.language, parts.outputFormat, parts.persona].join('|');
  return hashString(seed);
}

export function getCached(key: string): EnhanceResponse | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

export function setCached(key: string, value: EnhanceResponse): void {
  if (store.size > 5000) {
    const now = Date.now();
    for (const [k, v] of store) {
      if (v.expiresAt < now) store.delete(k);
    }
  }
  store.set(key, { value, expiresAt: Date.now() + TTL_MS });
}

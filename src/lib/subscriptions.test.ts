import { describe, it, expect } from 'vitest';
import { tokenQuota, dailyLimit, isUnlimited, isModelAllowed } from '@/lib/subscriptions';

describe('tokenQuota', () => {
  it('returns plan-specific quotas', () => {
    expect(tokenQuota('free')).toBe(50_000);
    expect(tokenQuota('pro')).toBe(1_000_000);
    expect(tokenQuota('team')).toBe(10_000_000);
  });
});

describe('dailyLimit', () => {
  it('returns plan-specific daily call limits', () => {
    expect(dailyLimit('free')).toBe(15);
    expect(dailyLimit('pro')).toBe(300);
    expect(dailyLimit('team')).toBe(2_000);
  });
});

describe('isUnlimited', () => {
  it('only team is unlimited', () => {
    expect(isUnlimited('free')).toBe(false);
    expect(isUnlimited('pro')).toBe(false);
    expect(isUnlimited('team')).toBe(true);
  });
});

describe('isModelAllowed', () => {
  it('free users only get gemini-flash', () => {
    expect(isModelAllowed('free', 'gemini-flash')).toBe(true);
    expect(isModelAllowed('free', 'claude-haiku')).toBe(false);
    expect(isModelAllowed('free', 'gpt-4o-mini')).toBe(false);
  });

  it('pro + team users get all models', () => {
    for (const plan of ['pro', 'team'] as const) {
      expect(isModelAllowed(plan, 'gemini-flash')).toBe(true);
      expect(isModelAllowed(plan, 'claude-haiku')).toBe(true);
      expect(isModelAllowed(plan, 'gpt-4o-mini')).toBe(true);
    }
  });
});
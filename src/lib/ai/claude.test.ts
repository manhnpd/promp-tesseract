import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock @anthropic-ai/sdk before importing the module under test.
const mockCreate = vi.fn();
vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: class MockAnthropic {
      messages = { create: mockCreate };
    },
  };
});

import { callClaude } from './claude';

describe('callClaude — Critical #6 truncation detection', () => {
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    mockCreate.mockReset();
  });

  afterEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
  });

  it('returns text when stop_reason is "end_turn" (normal completion)', async () => {
    mockCreate.mockResolvedValue({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: '{"enhanced":"hi"}' }],
      usage: { input_tokens: 10, output_tokens: 5 },
    });
    const r = await callClaude({ system: 's', user: 'u' }, 'claude-haiku', 777);
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ max_tokens: 777 }));
    expect(r.text).toBe('{"enhanced":"hi"}');
    expect(r.inputTokens).toBe(10);
    expect(r.outputTokens).toBe(5);
  });

  it('throws "truncated_max_tokens" when stop_reason is "max_tokens" (Critical #6)', async () => {
    mockCreate.mockResolvedValue({
      stop_reason: 'max_tokens',
      content: [{ type: 'text', text: '{"enhanced":"hi","' /* truncated */ }],
      usage: { input_tokens: 10, output_tokens: 2048 },
    });
    await expect(callClaude({ system: 's', user: 'u' })).rejects.toThrow(
      /truncated_max_tokens/,
    );
  });
});
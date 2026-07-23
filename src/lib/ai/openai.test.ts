import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the openai SDK before importing the module under test.
const mockCreate = vi.fn();
vi.mock('openai', () => {
  return {
    default: class MockOpenAI {
      chat = { completions: { create: mockCreate } };
    },
  };
});

import { callOpenAI } from './openai';

describe('callOpenAI — Critical #6 truncation detection', () => {
  beforeEach(() => {
    process.env.OPENAI_API_KEY = 'test-key';
    mockCreate.mockReset();
  });

  afterEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  it('returns text when finish_reason is "stop" (normal completion)', async () => {
    mockCreate.mockResolvedValue({
      choices: [
        {
          finish_reason: 'stop',
          message: { content: '{"enhanced":"hi"}' },
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    });
    const r = await callOpenAI({ system: 's', user: 'u' }, 'gpt-4o-mini', 777);
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ max_tokens: 777 }));
    expect(r.text).toBe('{"enhanced":"hi"}');
    expect(r.inputTokens).toBe(10);
    expect(r.outputTokens).toBe(5);
  });

  it('throws "truncated_max_tokens" when finish_reason is "length" (Critical #6)', async () => {
    mockCreate.mockResolvedValue({
      choices: [
        {
          finish_reason: 'length',
          message: { content: '{"enhanced":"hi","' /* truncated */ },
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 2048 },
    });
    await expect(callOpenAI({ system: 's', user: 'u' })).rejects.toThrow(
      /truncated_max_tokens/,
    );
  });
});
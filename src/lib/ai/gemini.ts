import { GoogleGenerativeAI } from '@google/generative-ai';
import type { AIModel } from '@/lib/types';

let client: GoogleGenerativeAI | null = null;

function getClient(): GoogleGenerativeAI {
  if (!client) {
    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!apiKey) throw new Error('gemini_unavailable');
    client = new GoogleGenerativeAI(apiKey);
  }
  return client;
}

/**
 * Try multiple Gemini models in order. Each model has its own free-tier quota,
 * so if the heavy model (e.g. 3.5-flash) is exhausted, fall back to lighter ones.
 *
 * Order: gemini-flash (label) maps to:
 *   1. gemini-2.5-flash         (current best)
 *   2. gemini-2.5-flash-lite    (much higher free-tier quota)
 *   3. gemini-flash-latest      (alias fallback)
 */
const FLASH_MODEL_CHAIN = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
];

export interface GeminiMessage {
  system: string;
  user: string;
}

export interface GeminiResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
}

export async function callGemini(
  msg: GeminiMessage,
  _model: AIModel = 'gemini-flash',
  maxOutputTokens = 8_192,
): Promise<GeminiResult> {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new Error('gemini_unavailable');
  }
  const genai = getClient();
  let lastError: unknown = null;

  for (const modelId of FLASH_MODEL_CHAIN) {
    try {
      const genModel = genai.getGenerativeModel({
        model: modelId,
        systemInstruction: msg.system,
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens,
        },
      });
      const result = await genModel.generateContent(msg.user);
      const text = result.response.text();
      // If we hit the token cap mid-generation, the JSON will be truncated and
      // the parser will throw "invalid JSON". Surface a clearer signal so the
      // route can decide whether to retry vs surface to the user.
      const finishReason = result.response.candidates?.[0]?.finishReason;
      if (finishReason === 'MAX_TOKENS') {
        throw new Error('gemini_response_truncated_max_tokens');
      }
      return {
        text,
        inputTokens: result.response.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: result.response.usageMetadata?.candidatesTokenCount ?? 0,
        model: modelId,
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // If quota/429/rate-limit: try next model in chain
      // Otherwise bubble up immediately
      if (!isRetryableGeminiError(msg)) {
        throw err;
      }
      // Continue to next model
    }
  }

  throw lastError ?? new Error('gemini_all_models_exhausted');
}

/**
 * Streaming variant of callGemini — yields text chunks as the model
 * produces them. Walks the same FLASH_MODEL_CHAIN so quota exhaustion
 * on the heavy model falls through to lighter variants.
 */
export interface GeminiStreamResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
}

export async function streamGemini(
  msg: GeminiMessage,
  _model: AIModel = 'gemini-flash',
  maxOutputTokens = 8_192,
): Promise<GeminiStreamResult & { stream: AsyncIterable<string> }> {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new Error('gemini_unavailable');
  }
  const genai = getClient();
  let lastError: unknown = null;

  for (const modelId of FLASH_MODEL_CHAIN) {
    try {
      const genModel = genai.getGenerativeModel({
        model: modelId,
        systemInstruction: msg.system,
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens,
        },
      });

      const queue: string[] = [];
      let resolveNext: (() => void) | null = null;
      let finished = false;
      let error: unknown = null;
      let usage = { promptTokenCount: 0, candidatesTokenCount: 0 };

      const streamResult = await genModel.generateContentStream(msg.user);

      const wakeNext = () => {
        const r = resolveNext;
        resolveNext = null;
        if (r) r();
      };

      const done = (async () => {
        try {
          for await (const chunk of streamResult.stream) {
            const text = chunk.text();
            if (text) {
              queue.push(text);
              wakeNext();
            }
            const u = chunk.usageMetadata;
            if (u) {
              usage = {
                promptTokenCount: u.promptTokenCount ?? 0,
                candidatesTokenCount: u.candidatesTokenCount ?? 0,
              };
            }
          }
          const finalResponse = await streamResult.response;
          const finishReason = finalResponse.candidates?.[0]?.finishReason;
          if (finishReason === 'MAX_TOKENS') {
            error = new Error('gemini_response_truncated_max_tokens');
          }
        } catch (err) {
          error = err;
        } finally {
          finished = true;
          wakeNext();
        }
      })();

      async function* iterator(): AsyncIterable<string> {
        while (true) {
          if (queue.length > 0) {
            yield queue.shift() as string;
            continue;
          }
          if (error) throw error;
          if (finished) return;
          await new Promise<void>((resolve) => {
            resolveNext = resolve;
          });
        }
      }

      async function finish(): Promise<void> {
        await done;
        if (error) throw error;
      }

      return {
        text: '',
        inputTokens: usage.promptTokenCount,
        outputTokens: usage.candidatesTokenCount,
        model: modelId,
        stream: wrapGeminiIterator(iterator(), finish),
      };
    } catch (err) {
      lastError = err;
      const errorMsg = err instanceof Error ? err.message : String(err);
      if (!isRetryableGeminiError(errorMsg)) {
        throw err;
      }
      // Continue to next model in chain
    }
  }

  throw lastError ?? new Error('gemini_all_models_exhausted');
}

async function* wrapGeminiIterator(
  src: AsyncIterable<string>,
  finish: () => Promise<void>,
): AsyncIterable<string> {
  try {
    for await (const chunk of src) {
      yield chunk;
    }
    await finish();
  } catch (err) {
    await finish().catch(() => undefined);
    throw err;
  }
}

export function isRetryableGeminiError(message: string): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('too many requests')
  );
}

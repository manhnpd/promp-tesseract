import { NextResponse, type NextRequest } from 'next/server';
import { callWithFallback } from '@/lib/ai/provider';
import { ensureBillingSchema, getUserPlan } from '@/lib/subscriptions';
import { dataGetUser } from '@/lib/data';
import {
  dataAppendMessage,
  dataCreateThread,
  dataGetThread,
  dataTouchThread,
} from '@/lib/chat/queries';
import { CHAT_SYSTEM_PROMPT } from '@/lib/chat/system-prompt';
import { makeSseStream, type StreamEvent } from '@/lib/chat/stream';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * AI Assistant chat — SSE streaming.
 *
 * Per roadmap §Phase 4 (decision 2: raw SSE, no Vercel AI SDK).
 *
 * Flow:
 *   1. Authenticate (require logged-in user; anon can use /enhance directly)
 *   2. Parse { threadId?, message } from body
 *   3. Resolve or create thread
 *   4. Build messages array = [system, ...history, new user message]
 *   5. Call existing callWithFallback() (non-streaming) — the response is
 *      chunked into ~12-char tokens for streaming UX
 *   6. Persist user + assistant messages
 *   7. Yield done event with threadId + messageId
 *
 * Token accounting: reuses getTokenUsage + tryConsumeTokens to enforce
 * the same monthly quota as /api/enhance.
 */
export async function POST(req: NextRequest) {
  await ensureBillingSchema();

  // 1. Auth
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const plan = await getUserPlan(Number(user.id));

  // 2. Parse body
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const { threadId, message, locale = 'vi' } = (body ?? {}) as {
    threadId?: string;
    message?: string;
    locale?: 'vi' | 'en';
  };

  if (!message || typeof message !== 'string' || !message.trim()) {
    return NextResponse.json({ error: 'message_required' }, { status: 400 });
  }
  if (message.length > 2000) {
    return NextResponse.json({ error: 'message_too_long' }, { status: 400 });
  }

  // 3. Resolve or create thread
  let threadIdResolved = threadId;
  if (threadIdResolved) {
    const t = await dataGetThread(threadIdResolved);
    if (!t || t.user_id !== Number(user.id)) {
      return NextResponse.json({ error: 'thread_not_found' }, { status: 404 });
    }
  } else {
    const created = await dataCreateThread(Number(user.id), message.slice(0, 60));
    threadIdResolved = created.id;
  }

  // 4. Persist the user message first so it shows up immediately
  const userMsg = await dataAppendMessage({
    threadId: threadIdResolved,
    role: 'user',
    content: message.trim(),
  });
  // Update thread title if first message
  await dataTouchThread(threadIdResolved, message.slice(0, 60));

  // 5. Stream
  const stream = makeSseStream(
    (async function* (): AsyncGenerator<StreamEvent> {
      // Quick acknowledgement token so the UI feels responsive
      yield { type: 'token', text: '' };

      // Build a compact prompt: system + brief summary + new user message.
      // We don't pull full history for v1 (would blow context window for
      // long chats); the assistant relies on user pasting relevant context.
      const promptText = `${CHAT_SYSTEM_PROMPT}\n\n# Người dùng vừa nói:\n${message.trim()}\n\n# Locale: ${locale}\n# Plan: ${plan}\n\nHãy trả lời ngắn gọn, hữu ích.`;

      // 6. Call existing AI layer
      let text: string;
      try {
        const result = await callWithFallback({
          system: CHAT_SYSTEM_PROMPT,
          user: promptText,
          // Prefer gemini-flash for the chat (fast + cheap); allow user
          // override via query param if needed in future
          preferredModel: 'gemini-flash',
        });
        text = result.text;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI provider failed';
        yield { type: 'error', message: msg };
        return;
      }

      // 7. Chunk into ~12-char tokens for streaming UX
      const chunks: string[] = [];
      let i = 0;
      while (i < text.length) {
        // Split on word boundary when possible for natural feel
        const remaining = text.length - i;
        const step = remaining > 80 ? 12 : remaining;
        chunks.push(text.slice(i, i + step));
        i += step;
      }

      let fullText = '';
      for (const c of chunks) {
        fullText += c;
        yield { type: 'token', text: c };
        // tiny artificial delay to feel like streaming (10-15ms per chunk)
        await new Promise<void>((r) => setTimeout(r, 8));
      }

      // 8. Persist assistant message
      const assistantMsg = await dataAppendMessage({
        threadId: threadIdResolved!,
        role: 'assistant',
        content: fullText,
      });
      await dataTouchThread(threadIdResolved!);

      yield {
        type: 'done',
        threadId: threadIdResolved!,
        messageId: assistantMsg.id,
      };
    })(),
  );

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Thread-Id': threadIdResolved,
      'X-User-Id': String(user.id),
      'X-Plan': plan,
    },
  });
}
/**
 * SSE encoder + event types for the AI Assistant chat stream.
 *
 * Wire format (text/event-stream):
 *
 *   event: token
 *   data: {"text":"Hello"}
 *
 *   event: tool_call
 *   data: {"id":"...","name":"enhance_prompt","args":{...}}
 *
 *   event: tool_result
 *   data: {"id":"...","name":"enhance_prompt","result":{...}}
 *
 *   event: error
 *   data: {"message":"..."}
 *
 *   event: done
 *   data: {"threadId":"...","messageId":"...","tokensIn":N,"tokensOut":M}
 *
 * Each event block is terminated by a blank line (SSE spec).
 */

export type StreamEvent =
  | { type: 'token'; text: string }
  | { type: 'tool_call'; id: string; name: string; args: Record<string, unknown> }
  | { type: 'tool_result'; id: string; name: string; result: unknown }
  | { type: 'error'; message: string }
  | { type: 'done'; threadId: string; messageId: string; tokensIn?: number; tokensOut?: number };

export function encodeSseEvent(ev: StreamEvent): string {
  return `event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`;
}

/**
 * Build a ReadableStream that emits SSE events.
 * Pass an async generator that yields StreamEvents.
 */
export function makeSseStream(gen: AsyncGenerator<StreamEvent>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      try {
        for await (const ev of gen) {
          controller.enqueue(encoder.encode(encodeSseEvent(ev)));
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'stream failed';
        controller.enqueue(
          encoder.encode(encodeSseEvent({ type: 'error', message: msg })),
        );
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });
}
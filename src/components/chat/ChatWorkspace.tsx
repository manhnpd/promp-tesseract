'use client';

import { useEffect, useRef, useState } from 'react';
import { Sparkles, Send, Square, ArrowDown } from 'lucide-react';
import { useHotkeys } from '@/lib/hooks/useHotkeys';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

interface ChatMessageView {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  /** True while streaming — UI shows a blinking cursor */
  streaming?: boolean;
}

interface Props {
  userName: string;
}

/**
 * ChatWorkspace — single-thread view that streams from /api/chat.
 * Uses fetch + ReadableStream (not EventSource) so we can POST + cancel.
 */
export function ChatWorkspace({ userName }: Props) {
  const [messages, setMessages] = useState<ChatMessageView[]>([
    {
      id: 'sys-0',
      role: 'system',
      content: `Xin chào ${userName}! Mình là AI Assistant — chuyên giúp bạn viết prompt chất lượng cao. Mô tả ngắn về use case (hoặc paste prompt thô) để bắt đầu nhé.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const listEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const toast = useToast();

  // Auto-scroll on new messages
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages]);

  // Detect when user scrolls up (show "jump to bottom" button)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    function onScroll() {
      const distanceFromBottom = el!.scrollHeight - el!.scrollTop - el!.clientHeight;
      setShowScrollBtn(distanceFromBottom > 200);
    }
    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // Cmd/Ctrl+Enter inside textarea submits
  useHotkeys([
    {
      key: 'Enter',
      cmd: true,
      allowInInputs: true,
      handler: () => {
        if (!streaming && input.trim()) send();
      },
    },
  ]);

  async function send() {
    const text = input.trim();
    if (!text || streaming) return;
    setInput('');

    const tempUserId = `tmp-user-${Date.now()}`;
    const tempAssistantId = `tmp-asst-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempUserId, role: 'user', content: text },
      { id: tempAssistantId, role: 'assistant', content: '', streaming: true },
    ]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId, message: text }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }

      // Capture threadId from response header for next turns
      const headerTid = res.headers.get('X-Thread-Id');
      if (headerTid) setThreadId(headerTid);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let acc = '';

      // Stream SSE: parse event: ... data: ... chunks
      // Replace the temp assistant bubble's content with accumulated text
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // SSE events separated by blank line
        let sep;
        while ((sep = buffer.indexOf('\n\n')) !== -1) {
          const block = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);

          const lines = block.split('\n');
          let eventType = '';
          let dataLine = '';
          for (const ln of lines) {
            if (ln.startsWith('event:')) eventType = ln.slice(6).trim();
            else if (ln.startsWith('data:')) dataLine += ln.slice(5).trim();
          }
          if (!eventType || !dataLine) continue;
          try {
            const parsed = JSON.parse(dataLine);
            if (eventType === 'token' && typeof parsed.text === 'string') {
              acc += parsed.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId ? { ...m, content: acc } : m,
                ),
              );
            } else if (eventType === 'error') {
              throw new Error(parsed.message ?? 'stream error');
            } else if (eventType === 'done') {
              // Stream complete — server persisted the assistant message.
              // We could swap tempAssistantId for the server-issued id here.
            }
          } catch (err) {
            if (err instanceof SyntaxError) continue; // partial line — keep reading
            throw err;
          }
        }
      }

      // Mark streaming complete
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempAssistantId ? { ...m, streaming: false } : m,
        ),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra.';
      toast.error('Assistant error', msg);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempAssistantId
            ? { ...m, streaming: false, content: m.content || `[đã huỷ: ${msg}]` }
            : m,
        ),
      );
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  function jumpToBottom() {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  return (
    <div className="flex h-[calc(100vh-12rem)] min-h-[480px] flex-col overflow-hidden rounded-2xl border border-border bg-card/40 shadow-sm backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-secondary/30 px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-sm font-semibold">AI Assistant</h1>
            <p className="text-xs text-muted-foreground">
              Streaming · Gemini 2.5 Flash · {threadId ? 'thread đã lưu' : 'cuộc trò chuyện mới'}
            </p>
          </div>
        </div>
        {streaming ? (
          <button
            type="button"
            onClick={stop}
            className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-500/25 dark:text-red-300"
          >
            <Square className="h-3 w-3 fill-current" />
            Dừng
          </button>
        ) : null}
      </div>

      {/* Messages */}
      <div
        ref={scrollContainerRef}
        className="relative flex-1 overflow-y-auto px-4 py-5 sm:px-6"
      >
        <ul className="space-y-4">
          {messages.map((m) => (
            <MessageBubble key={m.id} message={m} />
          ))}
        </ul>
        <div ref={listEndRef} />

        {showScrollBtn ? (
          <button
            type="button"
            onClick={jumpToBottom}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full border border-border bg-card/80 p-2 shadow-md backdrop-blur-md hover:bg-secondary"
            aria-label="Cuộn xuống dưới"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {/* Input */}
      <div className="border-t border-border/60 bg-secondary/30 px-4 py-3 sm:px-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-end gap-2"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi AI — ví dụ: 'tôi cần viết prompt email chào hàng SaaS cho CEO logistics'"
            rows={2}
            disabled={streaming}
            aria-label="Tin nhắn"
            className="flex-1 resize-none rounded-lg border border-border bg-background p-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            maxLength={2000}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-50"
            aria-label="Gửi"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        <p className="mt-1.5 text-center text-[10px] text-muted-foreground">
          Enter để gửi · Shift+Enter xuống dòng · ⌘+Enter cũng gửi
        </p>
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessageView }) {
  if (message.role === 'system') {
    return (
      <li className="mx-auto max-w-md rounded-lg border border-dashed border-border/60 bg-secondary/20 px-4 py-2 text-center text-xs text-muted-foreground">
        {message.content}
      </li>
    );
  }
  const isUser = message.role === 'user';
  return (
    <li className={cn('flex w-full', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm',
          isUser
            ? 'bg-primary text-primary-foreground'
            : 'border border-border bg-secondary/60 text-foreground',
        )}
      >
        <div className="whitespace-pre-wrap break-words">
          {message.content}
          {message.streaming ? (
            <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-current align-middle opacity-60" />
          ) : null}
        </div>
      </div>
    </li>
  );
}
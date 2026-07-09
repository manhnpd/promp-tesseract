/**
 * Chat queries — server-side helpers for the AI Assistant chat feature.
 * Persists threads + messages so users get multi-turn history.
 */

import { queryAll, queryOne, queryRun } from '@/lib/db';
import { dbBackend } from '@/lib/db';

export type ChatRole = 'user' | 'assistant' | 'tool' | 'system';

export interface ChatThread {
  id: string;
  user_id: number;
  title: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  thread_id: string;
  role: ChatRole;
  content: string;
  tool_call_id: string | null;
  tool_name: string | null;
  tokens_in: number | null;
  tokens_out: number | null;
  created_at: string;
}

function newId(): string {
  return crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export async function dataCreateThread(userId: number, title?: string | null): Promise<ChatThread> {
  const id = newId();
  await queryRun(
    `INSERT INTO chat_threads (id, user_id, title) VALUES (?, ?, ?)`,
    [id, userId, title ?? null],
  );
  return (await dataGetThread(id))!;
}

export async function dataListThreads(userId: number, limit = 30): Promise<ChatThread[]> {
  return queryAll<ChatThread>(
    `SELECT * FROM chat_threads WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?`,
    [userId, limit],
  );
}

export async function dataGetThread(id: string): Promise<ChatThread | null> {
  return queryOne<ChatThread>(`SELECT * FROM chat_threads WHERE id = ?`, [id]);
}

export async function dataListMessages(threadId: string, limit = 200): Promise<ChatMessage[]> {
  return queryAll<ChatMessage>(
    `SELECT * FROM chat_messages WHERE thread_id = ? ORDER BY created_at ASC LIMIT ?`,
    [threadId, limit],
  );
}

export interface AppendMessageArgs {
  threadId: string;
  role: ChatRole;
  content: string;
  toolCallId?: string | null;
  toolName?: string | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
}

export async function dataAppendMessage(args: AppendMessageArgs): Promise<ChatMessage> {
  const id = newId();
  await queryRun(
    `INSERT INTO chat_messages (id, thread_id, role, content, tool_call_id, tool_name, tokens_in, tokens_out)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      args.threadId,
      args.role,
      args.content,
      args.toolCallId ?? null,
      args.toolName ?? null,
      args.tokensIn ?? null,
      args.tokensOut ?? null,
    ],
  );
  // Touch thread updated_at
  await queryRun(`UPDATE chat_threads SET updated_at = datetime('now') WHERE id = ?`, [
    args.threadId,
  ]);
  return (await queryOne<ChatMessage>(`SELECT * FROM chat_messages WHERE id = ?`, [id]))!;
}

export async function dataTouchThread(threadId: string, title?: string): Promise<void> {
  if (title) {
    await queryRun(`UPDATE chat_threads SET title = ?, updated_at = datetime('now') WHERE id = ?`, [
      title.slice(0, 100),
      threadId,
    ]);
  } else {
    await queryRun(`UPDATE chat_threads SET updated_at = datetime('now') WHERE id = ?`, [
      threadId,
    ]);
  }
}

export async function dataDeleteThread(id: string, userId: number): Promise<boolean> {
  const result = await queryRun(
    `DELETE FROM chat_threads WHERE id = ? AND user_id = ?`,
    [id, userId],
  );
  return result.changes > 0;
}

export function chatBackend(): 'turso' | 'sqlite' {
  return dbBackend();
}
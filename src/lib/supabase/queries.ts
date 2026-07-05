/**
 * Unified data layer that prefers Supabase but falls back to SQLite.
 * This lets the app work end-to-end either with or without Supabase configured.
 */

import { isSupabaseConfigured } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/server';

export type PromptRow = {
  id: number | string;
  slug: string;
  original: string;
  enhanced: string;
  changes: { what: string; why: string }[];
  quality: Record<string, number>;
  model: string;
  framework: string;
  language: string;
  persona: string | null;
  granularity: string | null;
  output_format: string | null;
  is_public: boolean;
  view_count: number;
  created_at: string;
  user_id?: string | number;
};

export type UserMe = { id: string; email: string; name: string | null } | null;

/**
 * Choose Supabase vs SQLite based on environment.
 * All exports follow the same calling convention regardless of backend.
 */

/** Sign up using Supabase Auth (email + password). */
export async function supaSignUp(
  email: string,
  password: string,
  name?: string,
): Promise<{ user: UserMe; error: string | null }> {
  const { createUserClient } = await import('@/lib/supabase/server');
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name: name ?? null } },
  });
  if (error) return { user: null, error: error.message };
  const u = data.user;
  return {
    user: u
      ? { id: u.id, email: u.email ?? email, name: (u.user_metadata?.name as string | null) ?? name ?? null }
      : null,
    error: null,
  };
}

export async function supaSignIn(
  email: string,
  password: string,
): Promise<{ user: UserMe; error: string | null }> {
  const { createUserClient } = await import('@/lib/supabase/server');
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { user: null, error: error.message };
  const u = data.user;
  return {
    user: u
      ? { id: u.id, email: u.email ?? email, name: (u.user_metadata?.name as string | null) ?? null }
      : null,
    error: null,
  };
}

export async function supaSignOut(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { createUserClient } = await import('@/lib/supabase/server');
  const supabase = await createUserClient();
  await supabase.auth.signOut();
}

export async function supaGetUser(): Promise<UserMe> {
  if (!isSupabaseConfigured()) return null;
  const { createUserClient } = await import('@/lib/supabase/server');
  const supabase = await createUserClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  return {
    id: data.user.id,
    email: data.user.email ?? '',
    name: (data.user.user_metadata?.name as string | null) ?? null,
  };
}

/** Save a prompt to Supabase (requires user session). */
export async function supaSavePrompt(args: {
  userId: string;
  original: string;
  enhanced: string;
  changes: { what: string; why: string }[];
  quality: Record<string, number>;
  model: string;
  framework: string;
  language: string;
  persona?: string;
  granularity?: string;
  outputFormat?: string;
  isPublic?: boolean;
}): Promise<{ id: number | string; slug: string }> {
  const supabase = createAdminClient();
  const slugBase = args.enhanced
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'prompt';
  const slug = `${slugBase}-${Math.random().toString(36).slice(2, 8)}`;

  const { data, error } = await supabase
    .from('prompts')
    .insert({
      user_id: args.userId,
      slug,
      original: args.original,
      enhanced: args.enhanced,
      changes: args.changes,
      quality: args.quality,
      model: args.model,
      framework: args.framework,
      language: args.language,
      persona: args.persona ?? null,
      granularity: args.granularity ?? null,
      output_format: args.outputFormat ?? null,
      is_public: args.isPublic ?? false,
    })
    .select('id, slug')
    .single();

  if (error) throw new Error(error.message);
  return { id: data.id, slug: data.slug };
}

export async function supaListMyPrompts(userId: string, limit = 100): Promise<PromptRow[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('prompts')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as PromptRow[];
}

export async function supaListPublicPrompts(limit = 60): Promise<PromptRow[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from('prompts')
    .select('*')
    .eq('is_public', true)
    .order('view_count', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as PromptRow[];
}

export async function supaGetPrompt(
  id: number | string,
  opts: { isOwner: boolean },
): Promise<PromptRow | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase.from('prompts').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  if (!data.is_public && !opts.isOwner) return null;
  return data as PromptRow;
}

export async function supaUpdatePrompt(
  id: number | string,
  userId: string,
  action: 'publish' | 'unpublish' | 'delete',
): Promise<{ ok: boolean; isPublic?: boolean; deleted?: boolean }> {
  const supabase = createAdminClient();
  // Ensure ownership
  const { data: existing } = await supabase
    .from('prompts')
    .select('user_id')
    .eq('id', id)
    .maybeSingle();
  if (!existing || existing.user_id !== userId) {
    return { ok: false };
  }
  if (action === 'publish') {
    const { error } = await supabase.from('prompts').update({ is_public: true }).eq('id', id);
    if (error) throw new Error(error.message);
    return { ok: true, isPublic: true };
  }
  if (action === 'unpublish') {
    const { error } = await supabase.from('prompts').update({ is_public: false }).eq('id', id);
    if (error) throw new Error(error.message);
    return { ok: true, isPublic: false };
  }
  const { error } = await supabase.from('prompts').delete().eq('id', id);
  if (error) throw new Error(error.message);
  return { ok: true, deleted: true };
}

export async function supaBumpView(id: number | string): Promise<void> {
  try {
    const supabase = createAdminClient();
    await supabase.rpc('bump_prompt_view', { prompt_id: id });
  } catch {
    // Best-effort; the RPC may not exist. Use raw update instead.
    try {
      const supabase = createAdminClient();
      await supabase.rpc('increment_view_count' as never, { row_id: id } as never).then(
        () => undefined,
        async () => {
          // No RPC available; fall back to no-bump
        },
      );
    } catch {
      /* swallow — view count is non-critical */
    }
  }
}

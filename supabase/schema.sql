-- =============================================================
-- Prompt Optimizer - Supabase Schema
-- Paste this in Supabase SQL editor (Dashboard > SQL > New query)
-- =============================================================

-- Enable UUID (already on by default in Supabase)
create extension if not exists "pgcrypto";

-- ------------------- USERS TABLE -------------------
-- Supabase Auth already provides auth.users (with id, email, etc.)
-- We extend it with a public profiles table for app-specific fields.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null
);

-- Trigger to auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, new.raw_user_meta_data->>'name');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------- PROMPTS TABLE -------------------
create table if not exists public.prompts (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text unique not null,
  original text not null,
  enhanced text not null,
  changes jsonb not null default '[]'::jsonb,
  quality jsonb not null default '{}'::jsonb,
  model text not null,
  framework text not null,
  language text not null,
  persona text,
  granularity text,
  output_format text,
  is_public boolean default false not null,
  view_count integer default 0 not null,
  created_at timestamptz default now() not null
);

create index if not exists prompts_user_idx on public.prompts (user_id, created_at desc);
create index if not exists prompts_public_idx on public.prompts (is_public, created_at desc) where is_public = true;

-- ------------------- ROW LEVEL SECURITY -------------------
alter table public.profiles enable row level security;
alter table public.prompts enable row level security;

-- PROFILES: read own; update own
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- PROMPTS: read public + read own private; write/modify own only
drop policy if exists "prompts_select_public" on public.prompts;
create policy "prompts_select_public" on public.prompts
  for select using (is_public = true);

drop policy if exists "prompts_select_own" on public.prompts;
create policy "prompts_select_own" on public.prompts
  for select using (auth.uid() = user_id);

drop policy if exists "prompts_insert_own" on public.prompts;
create policy "prompts_insert_own" on public.prompts
  for insert with check (auth.uid() = user_id);

drop policy if exists "prompts_update_own" on public.prompts;
create policy "prompts_update_own" on public.prompts
  for update using (auth.uid() = user_id);

drop policy if exists "prompts_delete_own" on public.prompts;
create policy "prompts_delete_own" on public.prompts
  for delete using (auth.uid() = user_id);

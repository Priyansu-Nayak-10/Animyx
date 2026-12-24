-- Migration 0019: Studio & Creator follows (per-user, RLS-protected, cascades on account delete)

create table if not exists public.entity_follows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('studio', 'creator')),
  entity_id integer not null check (entity_id > 0),
  entity_name text not null,
  entity_image text,
  created_at timestamptz not null default now(),
  unique (user_id, entity_type, entity_id)
);

create index if not exists idx_entity_follows_user_created
  on public.entity_follows (user_id, created_at desc);

alter table public.entity_follows enable row level security;

drop policy if exists "Users can view own entity follows" on public.entity_follows;
create policy "Users can view own entity follows"
  on public.entity_follows
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own entity follows" on public.entity_follows;
create policy "Users can insert own entity follows"
  on public.entity_follows
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own entity follows" on public.entity_follows;
create policy "Users can delete own entity follows"
  on public.entity_follows
  for delete
  using (auth.uid() = user_id);

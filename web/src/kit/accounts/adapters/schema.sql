-- schema.sql - the tables and row rules supabase.ts expects (P1 1c: written now, not connected).
-- A user reads and adds only their own rows. Nothing in kit_saves is ever updated or deleted by a client:
-- no update or delete grant, no update or delete policy, and a trigger that refuses any UPDATE.
-- The one way rows go is the account itself going (kit_delete_me): the foreign keys cascade from auth.users.
-- Run once in the project's SQL editor. Re-running is safe (if not exists / or replace / drop ... if exists).

-- ---- profiles: one per auth user, made by a trigger, plan set only by the server (the pay kit, a service key) ----

create table if not exists public.kit_profiles (
  id       uuid primary key references auth.users (id) on delete cascade,
  name     text not null check (char_length(name) between 1 and 40),
  plan     text not null default 'free' check (plan in ('free', 'pro', 'class', 'company')),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  created  timestamptz not null default now()
);

alter table public.kit_profiles enable row level security;

revoke all on public.kit_profiles from anon, authenticated;
grant select on public.kit_profiles to authenticated;
grant update (name, settings) on public.kit_profiles to authenticated; -- not plan, not id

drop policy if exists kit_profiles_read on public.kit_profiles;
create policy kit_profiles_read on public.kit_profiles
  for select to authenticated using (id = (select auth.uid()));

drop policy if exists kit_profiles_edit on public.kit_profiles;
create policy kit_profiles_edit on public.kit_profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.kit_new_profile() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  insert into public.kit_profiles (id, name)
  values (new.id, coalesce(nullif(left(new.raw_user_meta_data ->> 'name', 40), ''), split_part(new.email, '@', 1)));
  return new;
end $$;

drop trigger if exists kit_new_profile on auth.users;
create trigger kit_new_profile after insert on auth.users
  for each row execute function public.kit_new_profile();

-- ---- saves: rows that are only ever added (P1 1d) ----

create table if not exists public.kit_saves (
  seq       bigint generated always as identity,                   -- the order rows were added in
  id        uuid not null default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  product   text not null check (char_length(product) between 1 and 200),
  scenario  text not null check (char_length(scenario) between 1 and 200),
  unit      text not null check (char_length(unit) between 1 and 200),
  seed      bigint not null,
  decisions jsonb not null check (jsonb_typeof(decisions) = 'array'),
  score     double precision not null,
  time      timestamptz not null default now(),                    -- an imported row keeps its own time
  version   text not null check (char_length(version) between 1 and 200),
  primary key (user_id, id)                                        -- import skips an id this user has: on conflict do nothing
);

create index if not exists kit_saves_user_seq on public.kit_saves (user_id, seq);

alter table public.kit_saves enable row level security;

revoke all on public.kit_saves from anon, authenticated;
grant select, insert on public.kit_saves to authenticated;          -- no update, no delete, no truncate

drop policy if exists kit_saves_read on public.kit_saves;
create policy kit_saves_read on public.kit_saves
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists kit_saves_add on public.kit_saves;
create policy kit_saves_add on public.kit_saves
  for insert to authenticated with check (user_id = (select auth.uid()));

-- belt and braces: even a service key cannot change a row. (No delete trigger: the account's own removal cascades.)
create or replace function public.kit_saves_frozen() returns trigger
  language plpgsql as $$
begin
  raise exception 'kit_saves rows are only ever added';
end $$;

drop trigger if exists kit_saves_frozen on public.kit_saves;
create trigger kit_saves_frozen before update on public.kit_saves
  for each row execute function public.kit_saves_frozen();

-- ---- remove: a user deletes their own account; profile and saves go with it by cascade ----

create or replace function public.kit_delete_me() returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not logged in';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.kit_delete_me() from public, anon;
grant execute on function public.kit_delete_me() to authenticated;
revoke all on function public.kit_new_profile() from public, anon, authenticated;

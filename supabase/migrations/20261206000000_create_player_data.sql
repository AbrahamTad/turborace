create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(btrim(display_name)) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.player_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  sound_enabled boolean not null default true,
  control_scheme text not null default 'keyboard'
    check (control_scheme in ('keyboard', 'mouse', 'touch'))
);

create table public.race_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  time_ms integer not null check (time_ms > 0),
  created_at timestamptz not null default now()
);

create index race_results_user_id_idx on public.race_results (user_id);

alter table public.profiles enable row level security;
alter table public.player_settings enable row level security;
alter table public.race_results enable row level security;

revoke all on public.profiles, public.player_settings, public.race_results
  from public, anon, authenticated;
grant select on public.profiles, public.player_settings, public.race_results to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant update (sound_enabled, control_scheme) on public.player_settings to authenticated;

-- Race results can only be saved by a trusted server.
grant select, insert on public.race_results to service_role;

create policy "Players read their profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Players edit their profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Players read their settings" on public.player_settings
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Players edit their settings" on public.player_settings
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Players read their results" on public.race_results
  for select to authenticated using ((select auth.uid()) = user_id);

create schema if not exists private;

-- Give each new account a profile and default settings.
create function private.create_turborace_account()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);
  insert into public.player_settings (user_id) values (new.id);
  return new;
end;
$$;

revoke execute on function private.create_turborace_account() from public, anon, authenticated;

create trigger create_turborace_account
  after insert on auth.users
  for each row execute function private.create_turborace_account();

-- Fill in the same defaults for accounts created before this migration.
insert into public.profiles (user_id) select id from auth.users on conflict do nothing;
insert into public.player_settings (user_id) select id from auth.users on conflict do nothing;

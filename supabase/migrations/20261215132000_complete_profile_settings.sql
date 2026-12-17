-- Existing signup rows stay in place. Players can also recover missing rows.
grant insert (user_id, display_name) on public.profiles to authenticated;
grant insert (user_id, sound_enabled, control_scheme) on public.player_settings to authenticated;

create policy "Players create their profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Players create their settings" on public.player_settings
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Anonymous Supabase Auth sessions also use the authenticated role.
create policy "Profiles require a registered account" on public.profiles
  as restrictive to authenticated using ((select auth.jwt() ->> 'is_anonymous') is distinct from 'true');

create policy "Settings require a registered account" on public.player_settings
  as restrictive to authenticated using ((select auth.jwt() ->> 'is_anonymous') is distinct from 'true');

-- Validate new writes without rewriting legacy names.
alter table public.profiles add constraint profiles_display_name_printable
  check (display_name !~ '[[:cntrl:]]' and display_name ~ '[^[:space:]]') not valid;

-- Use the caller's grants and RLS for both branches of each upsert.
-- The target ID ties the request to the account that opened the form.
create function public.save_player_profile(target_user_id uuid, new_display_name text)
returns text
language sql
security invoker set search_path = ''
as $$
  insert into public.profiles (user_id, display_name)
  values (target_user_id, new_display_name)
  on conflict (user_id) do update set display_name = excluded.display_name
  returning display_name;
$$;

create function public.save_player_settings(target_user_id uuid, new_sound_enabled boolean, new_control_scheme text)
returns public.player_settings
language sql
security invoker set search_path = ''
as $$
  insert into public.player_settings (user_id, sound_enabled, control_scheme)
  values (target_user_id, new_sound_enabled, new_control_scheme)
  on conflict (user_id) do update set
    sound_enabled = excluded.sound_enabled,
    control_scheme = excluded.control_scheme
  returning *;
$$;

revoke execute on function public.save_player_profile(uuid, text),
  public.save_player_settings(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.save_player_profile(uuid, text),
  public.save_player_settings(uuid, boolean, text) to authenticated;

-- A missing membership means Player. Only a trusted database operator can grant Admin.
create table private.admin_users (
  user_id uuid primary key references auth.users (id) on delete restrict
);

create table private.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  target_user_id uuid not null,
  action text not null check (action in ('promote', 'restrict', 'unrestrict', 'delete')),
  created_at timestamptz not null default now()
);

-- Keep IDs in the audit log even after the corresponding accounts are deleted.
alter table private.admin_users enable row level security;
alter table private.admin_audit_log enable row level security;
revoke all on private.admin_users, private.admin_audit_log from public, anon, authenticated;

-- The Data API verifies the JWT. Look up its live session to reject signed-out,
-- deleted, expired or restricted accounts even if their access token has time left.
create function private.has_active_session()
returns boolean
language sql stable
security definer set search_path = ''
as $$
  select exists (
    select 1
    from auth.sessions s
    join auth.users u on u.id = s.user_id
    where s.id = (auth.jwt()->>'session_id')::uuid
      and s.user_id = auth.uid()
      and u.deleted_at is null
      and (s.not_after is null or s.not_after > now())
      and (u.banned_until is null or u.banned_until <= now())
  );
$$;

revoke execute on function private.has_active_session() from public, anon, authenticated;
grant execute on function private.has_active_session() to authenticated;

-- Keep the existing owner checks and add the active-session requirement.
create policy "Profiles require an active session" on public.profiles
  as restrictive to authenticated
  using ((select private.has_active_session()));

create policy "Settings require an active session" on public.player_settings
  as restrictive to authenticated
  using ((select private.has_active_session()));

create policy "Results require an active session" on public.race_results
  as restrictive to authenticated
  using ((select private.has_active_session()));

create function private.require_admin()
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not private.has_active_session() or not exists (
    select 1 from private.admin_users a
    join auth.users u on u.id = a.user_id
    where a.user_id = auth.uid() and u.email_confirmed_at is not null and u.is_anonymous is not true
  ) then
    raise insufficient_privilege using message = 'Administrator access required';
  end if;
end;
$$;

revoke execute on function private.require_admin() from public, anon, authenticated;

create function public.admin_list_players(search_text text default '', page_number integer default 0)
returns table (
  user_id uuid,
  email text,
  display_name text,
  created_at timestamptz,
  email_verified boolean,
  restricted boolean,
  is_admin boolean
)
language plpgsql stable
security definer set search_path = ''
as $$
declare
  query text := lower(btrim(coalesce(search_text, '')));
begin
  perform private.require_admin();

  if char_length(query) > 200 or page_number is null or page_number < 0 then
    raise invalid_parameter_value using message = 'Invalid search or page';
  end if;

  return query
    select u.id, u.email::text, p.display_name, u.created_at,
      u.email_confirmed_at is not null, coalesce(u.banned_until > now(), false),
      a.user_id is not null
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join private.admin_users a on a.user_id = u.id
    where u.is_anonymous is not true and u.deleted_at is null and (
      query = '' or strpos(lower(coalesce(u.email, '')), query) > 0
      or strpos(lower(coalesce(p.display_name, '')), query) > 0
      or strpos(u.id::text, query) > 0
    )
    order by u.created_at desc nulls last, u.id
    limit 26 offset (page_number::bigint * 25);
end;
$$;

create function public.admin_manage_player(
  target_user_id uuid, requested_action text, confirmed_user_id uuid, delete_confirmation text default null
)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  target_is_admin boolean;
  target_restricted boolean;
begin
  -- Check before taking the lock, so ordinary players cannot queue Admin writes.
  perform private.require_admin();

  if target_user_id is null or confirmed_user_id is distinct from target_user_id then
    raise invalid_parameter_value using message = 'Confirm the target account';
  end if;
  if requested_action is null or requested_action not in ('restrict', 'unrestrict', 'delete') then
    raise invalid_parameter_value using message = 'Invalid account action';
  end if;

  if requested_action = 'delete' and delete_confirmation is distinct from 'DELETE' then
    raise invalid_parameter_value using message = 'Type DELETE to confirm account deletion';
  end if;

  -- Serialize moderation and membership changes. Recheck access after waiting.
  lock table private.admin_users in share row exclusive mode;
  perform private.require_admin();

  select coalesce(u.banned_until > now(), false) into target_restricted
  from auth.users u where u.id = target_user_id and u.is_anonymous is not true and u.deleted_at is null
  for update;

  if not found then
    raise sqlstate 'PT404' using message = 'Account no longer exists';
  end if;

  select exists (select 1 from private.admin_users a where a.user_id = target_user_id)
  into target_is_admin;

  if requested_action = 'delete' and target_is_admin and (
    select count(*) from private.admin_users a
    join auth.users u on u.id = a.user_id
    where u.email_confirmed_at is not null and u.deleted_at is null and u.is_anonymous is not true
      and (u.banned_until is null or u.banned_until <= now())
      and u.id <> target_user_id
  ) = 0 then
    raise sqlstate 'PT409' using message = 'The last active Admin cannot be deleted';
  end if;

  if target_user_id = auth.uid() then
    raise sqlstate 'PT409' using message = 'Ask another Admin to manage your account';
  end if;

  if requested_action = 'delete' then
    delete from private.admin_users where user_id = target_user_id;
    -- The foreign keys on profiles, settings and results clean up game data.
    delete from auth.users where id = target_user_id;
  else
    if target_is_admin then
      raise sqlstate 'PT409' using message = 'Only Player accounts can be restricted or unrestricted here';
    end if;

    -- Repeating a completed status change leaves the audit log unchanged.
    if target_restricted = (requested_action = 'restrict') then
      return;
    end if;

    if requested_action = 'restrict' then
      update auth.users set banned_until = now() + interval '100 years', updated_at = now()
      where id = target_user_id;
      delete from auth.sessions where user_id = target_user_id;
    else
      update auth.users set banned_until = null, updated_at = now()
      where id = target_user_id;
    end if;
  end if;

  insert into private.admin_audit_log (actor_user_id, target_user_id, action)
  values (auth.uid(), target_user_id, requested_action);
end;
$$;

revoke execute on function public.admin_list_players(text, integer),
  public.admin_manage_player(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.admin_list_players(text, integer),
  public.admin_manage_player(uuid, text, uuid, text) to authenticated;

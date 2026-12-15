begin;

-- Keep existing membership rows. An account with no membership is a Player.
alter table private.admin_users
  add column role text not null default 'admin' check (role in ('admin', 'owner'));

alter table private.admin_audit_log
  drop constraint admin_audit_log_action_check,
  add constraint admin_audit_log_action_check
    check (action in ('promote', 'demote', 'restrict', 'unrestrict', 'delete', 'clear_results')),
  add column previous_role text,
  add column new_role text;

create function private.active_account_role()
returns text
language sql stable
set search_path = ''
as $$
  select case when private.has_active_session() then coalesce((
    select a.role
    from private.admin_users a join auth.users u on u.id = a.user_id
    where a.user_id = auth.uid() and u.email_confirmed_at is not null and u.is_anonymous is not true
  ), 'player') end;
$$;

create function public.current_account_role()
returns text
language sql stable
security definer set search_path = ''
as $$
  select private.active_account_role();
$$;

create function private.require_staff(owner_only boolean default false)
returns text
language plpgsql stable
set search_path = ''
as $$
declare
  actor_role text := private.active_account_role();
begin
  if actor_role is null or actor_role = 'player' or (owner_only and actor_role <> 'owner') then
    raise insufficient_privilege using message = 'Required TurboRace role is missing';
  end if;
  return actor_role;
end;
$$;

create or replace function private.require_admin()
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform private.require_staff();
end;
$$;

-- Every dashboard mutation takes the same lock, then checks the actor again.
-- Row locks also reject stale authorization snapshots at stronger isolation levels.
create function private.lock_staff(owner_only boolean default false)
returns text
language plpgsql
set search_path = ''
as $$
begin
  perform private.require_staff(owner_only);
  lock table private.admin_users in share row exclusive mode;
  perform 1 from private.admin_users where user_id = auth.uid() for update;
  perform 1 from auth.users where id = auth.uid() for update;
  return private.require_staff(owner_only);
end;
$$;

create function private.protect_owner_membership()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.role = 'owner' then
    raise sqlstate 'PT409' using message = 'Owner membership is protected';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger protect_owner_membership
  before update or delete on private.admin_users
  for each row execute function private.protect_owner_membership();

-- Cover Auth soft deletion and restriction as well as hard deletion (the membership FK).
create function private.protect_owner_auth_account()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if (new.deleted_at is not null or new.email_confirmed_at is null or new.is_anonymous is true
      or new.banned_until > now())
    and exists (select 1 from private.admin_users a where a.user_id = old.id and a.role = 'owner')
  then
    raise sqlstate 'PT409' using message = 'Owner accounts must stay active and verified';
  end if;
  return new;
end;
$$;

create trigger protect_owner_auth_account
  before update of deleted_at, email_confirmed_at, is_anonymous, banned_until on auth.users
  for each row execute function private.protect_owner_auth_account();

-- Operator-only, outside the schemas exposed by PostgREST.
create function private.bootstrap_owner(verified_user_id uuid, verified_email text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  old_role text;
begin
  lock table private.admin_users in share row exclusive mode;
  if exists (select 1 from private.admin_users where role = 'owner') then
    raise sqlstate 'PT409' using message = 'An Owner already exists';
  end if;

  perform 1 from auth.users u
  where u.id = verified_user_id and lower(u.email) = lower(btrim(verified_email))
    and u.email_confirmed_at is not null and u.is_anonymous is not true and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= now())
  for update;
  if not found then
    raise invalid_parameter_value using message = 'Provide the UUID and email of an active, verified account';
  end if;

  select a.role into old_role from private.admin_users a where a.user_id = verified_user_id;
  insert into private.admin_users (user_id, role) values (verified_user_id, 'owner')
    on conflict (user_id) do update set role = excluded.role;
  insert into private.admin_audit_log (target_user_id, action, previous_role, new_role)
    values (verified_user_id, 'promote', coalesce(old_role, 'player'), 'owner');
  return verified_user_id;
end;
$$;

-- A single Owner is sufficient and prevents concurrent bootstraps at any isolation level.
create unique index admin_users_single_owner_idx on private.admin_users (role) where role = 'owner';

create function public.admin_list_accounts(
  search_text text default '', page_number integer default 0,
  role_filter text default 'all', status_filter text default 'all'
)
returns table (
  user_id uuid, email text, display_name text, created_at timestamptz,
  email_verified boolean, restricted boolean, role text
)
language plpgsql stable
security definer set search_path = ''
as $$
declare
  query text := lower(btrim(coalesce(search_text, '')));
begin
  perform private.require_staff();
  if char_length(query) > 200 or page_number is null or page_number < 0
    or role_filter is null or role_filter not in ('all', 'player', 'admin', 'owner')
    or status_filter is null or status_filter not in ('all', 'active', 'restricted')
  then
    raise invalid_parameter_value using message = 'Invalid search, filter or page';
  end if;

  return query
    select u.id, u.email::text, p.display_name, u.created_at,
      u.email_confirmed_at is not null, coalesce(u.banned_until > now(), false),
      coalesce(a.role, 'player')
    from auth.users u
    left join public.profiles p on p.user_id = u.id
    left join private.admin_users a on a.user_id = u.id
    where u.is_anonymous is not true and u.deleted_at is null
      and (role_filter = 'all' or role_filter = coalesce(a.role, 'player'))
      and (status_filter = 'all' or (status_filter = 'restricted') = coalesce(u.banned_until > now(), false))
      and (query = '' or strpos(lower(coalesce(u.email, '')), query) > 0
        or strpos(lower(coalesce(p.display_name, '')), query) > 0 or strpos(u.id::text, query) > 0)
    order by u.created_at desc nulls last, u.id
    limit 26 offset (page_number::bigint * 25);
end;
$$;

-- Preserve the existing endpoint and its result shape for older clients.
create or replace function public.admin_list_players(search_text text default '', page_number integer default 0)
returns table (
  user_id uuid, email text, display_name text, created_at timestamptz,
  email_verified boolean, restricted boolean, is_admin boolean
)
language sql stable
security definer set search_path = ''
as $$
  select a.user_id, a.email, a.display_name, a.created_at, a.email_verified, a.restricted,
    a.role in ('admin', 'owner')
  from public.admin_list_accounts(search_text, page_number) a;
$$;

create function public.admin_set_account_role(
  target_user_id uuid, expected_role text, requested_role text, confirmation text
)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  target auth.users%rowtype;
  old_role text;
begin
  perform private.lock_staff(true);
  if confirmation is distinct from 'CHANGE ROLE' or target_user_id is null or expected_role is null
    or expected_role not in ('admin', 'player') or requested_role is null
    or requested_role not in ('admin', 'player') or requested_role = expected_role
  then
    raise invalid_parameter_value using message = 'Confirm a change between Player and Admin';
  end if;

  select * into target from auth.users u
    where u.id = target_user_id and u.is_anonymous is not true and u.deleted_at is null
    for update;
  if not found then
    raise sqlstate 'PT404' using message = 'Account no longer exists';
  end if;
  select a.role into old_role from private.admin_users a where a.user_id = target_user_id;
  old_role := coalesce(old_role, 'player');
  if target_user_id = auth.uid() or old_role = 'owner' then
    raise insufficient_privilege using message = 'Owner roles are protected';
  end if;
  if old_role <> expected_role then
    raise sqlstate 'PT409' using message = 'The role changed. Refresh the list and confirm again.';
  end if;

  if requested_role = 'admin' then
    if target.email_confirmed_at is null or target.banned_until > now() then
      raise sqlstate 'PT409' using message = 'Only active, verified accounts can become Admin';
    end if;
    insert into private.admin_users (user_id, role) values (target_user_id, 'admin');
  else
    delete from private.admin_users where user_id = target_user_id;
  end if;

  insert into private.admin_audit_log (actor_user_id, target_user_id, action, previous_role, new_role)
  values (auth.uid(), target_user_id, case when requested_role = 'admin' then 'promote' else 'demote' end,
    old_role, requested_role);
end;
$$;

create or replace function public.admin_manage_player(
  target_user_id uuid, requested_action text, confirmed_user_id uuid, delete_confirmation text default null
)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  actor_role text;
  target_role text;
  target_restricted boolean;
begin
  actor_role := private.lock_staff();

  if target_user_id is null or confirmed_user_id is distinct from target_user_id then
    raise invalid_parameter_value using message = 'Confirm the target account';
  end if;
  if requested_action is null or requested_action not in ('restrict', 'unrestrict', 'delete', 'clear_results') then
    raise invalid_parameter_value using message = 'Invalid account action';
  end if;
  if requested_action = 'delete' and delete_confirmation is distinct from 'DELETE' then
    raise invalid_parameter_value using message = 'Type DELETE to confirm account deletion';
  end if;
  if requested_action = 'clear_results' and delete_confirmation is distinct from 'CLEAR RESULTS' then
    raise invalid_parameter_value using message = 'Type CLEAR RESULTS to confirm removal';
  end if;

  select coalesce(u.banned_until > now(), false) into target_restricted
  from auth.users u where u.id = target_user_id and u.is_anonymous is not true and u.deleted_at is null
  for update;
  if not found then
    raise sqlstate 'PT404' using message = 'Account no longer exists';
  end if;
  select a.role into target_role from private.admin_users a where a.user_id = target_user_id;
  target_role := coalesce(target_role, 'player');

  if target_user_id = auth.uid() or target_role = 'owner'
    or (actor_role = 'admin' and target_role <> 'player')
  then
    raise insufficient_privilege using message = 'This account is protected from this action';
  end if;

  case requested_action
    when 'delete' then
      delete from private.admin_users where user_id = target_user_id;
      delete from auth.users where id = target_user_id;
    when 'clear_results' then
      delete from public.race_results where user_id = target_user_id;
      if not found then return; end if;
    when 'restrict' then
      if target_restricted then return; end if;
      update auth.users set banned_until = now() + interval '100 years', updated_at = now()
      where id = target_user_id;
      delete from auth.sessions where user_id = target_user_id;
    when 'unrestrict' then
      if not target_restricted then return; end if;
      update auth.users set banned_until = null, updated_at = now() where id = target_user_id;
  end case;

  insert into private.admin_audit_log (actor_user_id, target_user_id, action)
  values (auth.uid(), target_user_id, requested_action);
end;
$$;

create function public.admin_list_activity(page_number integer default 0)
returns table (
  id bigint, created_at timestamptz, actor_user_id uuid, actor_email text,
  target_user_id uuid, target_email text, action text, previous_role text, new_role text
)
language plpgsql stable
security definer set search_path = ''
as $$
begin
  perform private.require_staff(true);
  if page_number is null or page_number < 0 then
    raise invalid_parameter_value using message = 'Invalid page';
  end if;

  return query
    select l.id, l.created_at, l.actor_user_id, actor.email::text, l.target_user_id, target.email::text,
      l.action, l.previous_role, l.new_role
    from private.admin_audit_log l
    left join auth.users actor on actor.id = l.actor_user_id
    left join auth.users target on target.id = l.target_user_id
    order by l.id desc
    limit 26 offset (page_number::bigint * 25);
end;
$$;

revoke execute on function private.active_account_role(), private.require_staff(boolean),
  private.lock_staff(boolean), private.protect_owner_membership(), private.protect_owner_auth_account(),
  private.bootstrap_owner(uuid, text) from public, anon, authenticated, service_role;
revoke execute on function public.current_account_role(), public.admin_list_accounts(text, integer, text, text),
  public.admin_set_account_role(uuid, text, text, text), public.admin_list_activity(integer)
  from public, anon, authenticated, service_role;
grant execute on function public.current_account_role(), public.admin_list_accounts(text, integer, text, text),
  public.admin_set_account_role(uuid, text, text, text), public.admin_list_activity(integer) to authenticated;

commit;

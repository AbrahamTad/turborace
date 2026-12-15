begin;

-- Keep the submission ID after moderation removes a result. Account deletion
-- removes both the result and the receipt via their foreign keys.
create table private.race_result_receipts (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade
);
create index race_result_receipts_user_id_idx on private.race_result_receipts (user_id);
revoke all on private.race_result_receipts from public, anon, authenticated, service_role;

create function public.save_race_result(
  race_id uuid, expected_user_id uuid, finishing_time_ms integer, completed_laps integer
)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  player_id uuid := auth.uid();
begin
  if player_id is null or player_id is distinct from expected_user_id then
    raise insufficient_privilege using message = 'Race belongs to a different account';
  end if;

  -- Serialize with account restriction, deletion, and clearing results.
  perform 1 from auth.users u where u.id = player_id and u.is_anonymous is not true for share;
  if not found or not private.has_active_session() then
    raise insufficient_privilege using message = 'An active TurboRace account is required';
  end if;

  -- Phaser verifies checkpoints and the finish crossing. The server checks
  -- the submission shape and a conservative lower bound for the 900 m track.
  if race_id is null or completed_laps is distinct from 1
    or finishing_time_ms is null or finishing_time_ms < 14000
  then
    raise invalid_parameter_value using message = 'Invalid race completion or finishing time';
  end if;

  insert into private.race_result_receipts (id, user_id)
    values (race_id, player_id) on conflict (id) do nothing;
  if not found then
    if not exists (
      select 1 from private.race_result_receipts receipt
      where receipt.id = race_id and receipt.user_id = player_id
    ) or exists (
      select 1 from public.race_results result
      where result.id = race_id and result.time_ms <> finishing_time_ms
    ) then
      raise sqlstate 'PT409' using message = 'Race ID already used';
    end if;
    return;
  end if;

  insert into public.race_results (id, user_id, time_ms)
    values (race_id, player_id, finishing_time_ms);
end;
$$;

revoke execute on function public.save_race_result(uuid, uuid, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.save_race_result(uuid, uuid, integer, integer) to authenticated;

commit;

begin;

create or replace function public.race_leaderboard()
returns table ("position" integer, display_name text, time_ms integer)
language sql stable
security definer set search_path = ''
as $$
  with best_runs as (
    select distinct on (r.user_id) r.user_id, r.time_ms, r.created_at, r.id
    from public.race_results r
    order by r.user_id, r.time_ms, r.created_at, r.id
  )
  select row_number() over (order by r.time_ms, r.created_at, r.id)::integer,
    coalesce(p.display_name, 'Player'), r.time_ms
  from best_runs r
  left join public.profiles p on p.user_id = r.user_id
  order by r.time_ms, r.created_at, r.id
  limit 10;
$$;

commit;

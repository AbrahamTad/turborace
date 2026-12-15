begin;

create index race_results_rank_idx on public.race_results (time_ms, created_at, id);

-- The public projection exposes only rank, the saved public name and time.
create function public.race_leaderboard()
returns table ("position" integer, display_name text, time_ms integer)
language sql stable
security definer set search_path = ''
as $$
  select row_number() over (order by r.time_ms, r.created_at, r.id)::integer,
    coalesce(p.display_name, 'Player'), r.time_ms
  from public.race_results r
  left join public.profiles p on p.user_id = r.user_id
  order by r.time_ms, r.created_at, r.id
  limit 10;
$$;

revoke execute on function public.race_leaderboard() from public, anon, authenticated, service_role;
grant execute on function public.race_leaderboard() to anon, authenticated;

commit;

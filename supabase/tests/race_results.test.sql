begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(20);

insert into auth.users (id, email, is_anonymous) values
  ('10000000-0000-0000-0000-000000000001', 'lina.sjoberg@example.test', false),
  ('10000000-0000-0000-0000-000000000002', 'felix.berg@example.test', false),
  ('10000000-0000-0000-0000-000000000003', null, true);
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-000000000011', '10000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000022', '10000000-0000-0000-0000-000000000002'),
  ('10000000-0000-0000-0000-000000000033', '10000000-0000-0000-0000-000000000003');

update public.profiles set display_name = 'Lina Sjöberg' where user_id = '10000000-0000-0000-0000-000000000001';

set local role anon;
select throws_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000101',
  '10000000-0000-0000-0000-000000000001', 20000, 1) $$,
  '42501', null, 'Guests cannot submit results');
select throws_ok('select * from public.race_results', '42501', null, 'Guests cannot read raw results');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","session_id":"10000000-0000-0000-0000-000000000033"}';
select throws_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000103',
  '10000000-0000-0000-0000-000000000003', 20000, 1) $$,
  '42501', null, 'Supabase anonymous users cannot submit results');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","session_id":"10000000-0000-0000-0000-000000000011"}';
select throws_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000101',
  '10000000-0000-0000-0000-000000000002', 20000, 1) $$,
  '42501', null, 'Cannot submit as a different account');
select throws_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000101',
  '10000000-0000-0000-0000-000000000001', 20000, 0) $$,
  '22023', null, 'Unfinished submissions are rejected');
select throws_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000101',
  '10000000-0000-0000-0000-000000000001', 500, 1) $$,
  '22023', null, 'Implausibly fast submissions are rejected');
select lives_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000101',
  '10000000-0000-0000-0000-000000000001', 20000, 1) $$, 'A completed race is saved through the RPC');
select lives_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000101',
  '10000000-0000-0000-0000-000000000001', 20000, 1) $$, 'An identical retry succeeds');
select throws_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000101',
  '10000000-0000-0000-0000-000000000001', 19000, 1) $$, 'PT409', null, 'Retries cannot change the saved time');
select results_eq('select time_ms from public.race_results', 'values (20000)', 'Only one result is stored');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002","session_id":"10000000-0000-0000-0000-000000000022"}';
select is_empty('select * from public.race_results', 'Other players cannot read the result');
select throws_ok('update public.race_results set time_ms = 14000', '42501', null, 'Other players cannot edit results');
select throws_ok('delete from public.race_results', '42501', null, 'Other players cannot delete results');
select throws_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000101',
  '10000000-0000-0000-0000-000000000002', 20000, 1) $$, 'PT409', null, 'Other players cannot reuse a submitted race ID');
select public.save_race_result('10000000-0000-0000-0000-000000000102', auth.uid(), 20000, 1);
select public.save_race_result('10000000-0000-0000-0000-000000000104', auth.uid(), 20000, 1);
reset role;

-- These runs share a finishing time. Give Felix's best result an earlier
-- timestamp to verify the chronological tie break before testing UUID order.
update public.race_results set created_at = now() - interval '1 second'
  where id = '10000000-0000-0000-0000-000000000102';
set local role anon;
select results_eq('select * from public.race_leaderboard()',
  $$ values (1, 'Player'::text, 20000), (2, 'Lina Sjöberg'::text, 20000) $$,
  'Public rankings show one row per account and put earlier saves first in a tie');
reset role;
update public.race_results set created_at = now();
set local role anon;
select results_eq('select * from public.race_leaderboard()',
  $$ values (1, 'Lina Sjöberg'::text, 20000), (2, 'Player'::text, 20000) $$,
  'Result UUID breaks ties on both time and timestamp');
reset role;

update public.race_results set time_ms = 18000
  where id = '10000000-0000-0000-0000-000000000104';
set local role anon;
select results_eq('select * from public.race_leaderboard()',
  $$ values (1, 'Player'::text, 18000), (2, 'Lina Sjöberg'::text, 20000) $$,
  'Public rankings use each account''s fastest run');
reset role;

delete from public.race_results where id = '10000000-0000-0000-0000-000000000101';
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","session_id":"10000000-0000-0000-0000-000000000011"}';
select public.save_race_result('10000000-0000-0000-0000-000000000101', auth.uid(), 20000, 1);
select is_empty('select * from public.race_results', 'Retry cannot restore a result removed by moderation');
reset role;

delete from auth.sessions where id = '10000000-0000-0000-0000-000000000011';
set local role authenticated;
select throws_ok($$ select public.save_race_result('10000000-0000-0000-0000-000000000105',
  '10000000-0000-0000-0000-000000000001', 20000, 1) $$, '42501', null, 'A revoked session cannot submit races');
reset role;

update public.profiles set display_name = 'Felix Berg' where user_id = '10000000-0000-0000-0000-000000000002';
set local role anon;
select is((select display_name from public.race_leaderboard() where "position" = 1),
  'Felix Berg', 'The public board uses the current display name');
reset role;

select * from finish();
rollback;

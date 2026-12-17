begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(40);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'emma.larsson@example.test'),
  ('00000000-0000-0000-0000-000000000002', 'oscar.berg@example.test');

insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000002');

set local role service_role;
insert into public.race_results (user_id, time_ms) values
  ('00000000-0000-0000-0000-000000000001', 12000),
  ('00000000-0000-0000-0000-000000000002', 15000);
reset role;

select is((select count(*) from public.profiles
  where user_id in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002')),
  2::bigint, 'Signup creates profiles');
select is((select count(*) from public.player_settings
  where user_id in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002')),
  2::bigint, 'Signup creates settings');
select is((select count(*) from pg_tables where schemaname = 'public' and rowsecurity
  and tablename in ('profiles', 'player_settings', 'race_results')), 3::bigint, 'All three tables have RLS');

update public.profiles set display_name = 'Oscar Berg' where user_id = '00000000-0000-0000-0000-000000000002';

set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'Guests cannot read profiles');
select throws_ok('select * from public.player_settings', '42501', null, 'Guests cannot read settings');
select throws_ok('select * from public.race_results', '42501', null, 'Guests cannot read results');
select throws_ok($$ select public.save_player_profile(auth.uid(), null) $$,
  '42501', null, 'Guests cannot save profiles');
select throws_ok($$ select public.save_player_settings(auth.uid(), true, 'keyboard') $$,
  '42501', null, 'Guests cannot save settings');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","session_id":"00000000-0000-0000-0000-000000000011"}';

select results_eq('select user_id from public.profiles',
  $$ values ('00000000-0000-0000-0000-000000000001'::uuid) $$, 'Only the owner can read a profile');
select results_eq('select user_id from public.player_settings',
  $$ values ('00000000-0000-0000-0000-000000000001'::uuid) $$, 'Only the owner can read settings');
select results_eq('select time_ms from public.race_results', 'values (12000)', 'Only the owner can read results');
select is(public.save_player_profile(auth.uid(), 'Emma Larsson'), 'Emma Larsson', 'Players can save a display name');
select results_eq($$ select sound_enabled, control_scheme from public.save_player_settings(auth.uid(), false, 'touch') $$,
  $$ values (false, 'touch'::text) $$, 'Players can save their sound and controls');
select throws_ok($$ select public.save_player_profile(auth.uid(), repeat('a', 41)) $$,
  '23514', null, 'Names longer than forty characters are rejected');
select throws_ok($$ select public.save_player_profile(auth.uid(), E'Emma\tLarsson') $$,
  '23514', null, 'Control characters in a name are rejected');
select throws_ok($$ select public.save_player_settings(auth.uid(), true, 'invalid') $$,
  '23514', null, 'Invalid controls are rejected');

select is_empty($$ update public.profiles set display_name = 'Other driver'
  where user_id = '00000000-0000-0000-0000-000000000002' returning user_id $$, 'Players cannot update other profiles');
select is_empty($$ update public.player_settings set sound_enabled = false
  where user_id = '00000000-0000-0000-0000-000000000002' returning user_id $$, 'Players cannot update other settings');
select throws_ok($$ select public.save_player_profile('00000000-0000-0000-0000-000000000002', null) $$,
  '42501', null, 'Players cannot clear another account’s display name');
select throws_ok($$ select public.save_player_settings('00000000-0000-0000-0000-000000000002', true, 'keyboard') $$,
  '42501', null, 'Players cannot reset another account’s settings');
select is(public.save_player_profile(auth.uid(), null), null, 'Players can clear their name');
select results_eq($$ select sound_enabled, control_scheme from public.save_player_settings(auth.uid(), true, 'keyboard') $$,
  $$ values (true, 'keyboard'::text) $$, 'Players can restore default controls and sound');
select is((select count(*) from public.race_results), 1::bigint, 'Resetting preferences keeps the race history');

select throws_ok('delete from public.profiles', '42501', null, 'Players cannot delete profiles directly');
select throws_ok('delete from public.player_settings', '42501', null, 'Players cannot delete settings directly');
select throws_ok('update public.profiles set user_id = user_id', '42501', null, 'Profile ownership is protected');
select throws_ok('update public.player_settings set user_id = user_id', '42501', null, 'Settings ownership is protected');
select throws_ok('insert into public.race_results (user_id, time_ms) values (auth.uid(), 1)',
  '42501', null, 'Players cannot insert results, even for themselves');
select throws_ok('update public.race_results set time_ms = 1', '42501', null, 'Players cannot edit results');
select throws_ok('delete from public.race_results', '42501', null, 'Players cannot delete results');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","session_id":"00000000-0000-0000-0000-000000000022"}';
select results_eq('select time_ms from public.race_results', 'values (15000)', 'The second player sees their result');
select results_eq('select display_name from public.profiles', $$ values ('Oscar Berg'::text) $$, 'The second player kept their profile');
select results_eq('select sound_enabled from public.player_settings', 'values (true)', 'The second player kept their settings');
reset role;

-- Reproduce a legacy account with missing rows inside this transaction.
delete from public.profiles where user_id = '00000000-0000-0000-0000-000000000001';
delete from public.player_settings where user_id = '00000000-0000-0000-0000-000000000001';
set local role authenticated;
select throws_ok($$ select public.save_player_profile('00000000-0000-0000-0000-000000000001', 'Emma Larsson') $$,
  '42501', null, 'Players cannot recreate someone else’s profile');
select throws_ok($$ select public.save_player_settings('00000000-0000-0000-0000-000000000001', false, 'mouse') $$,
  '42501', null, 'Players cannot recreate someone else’s settings');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","session_id":"00000000-0000-0000-0000-000000000011","is_anonymous":true}';
select throws_ok($$ select public.save_player_profile(auth.uid(), 'Emma Larsson') $$,
  '42501', null, 'Anonymous Auth sessions cannot create a profile');
select throws_ok($$ select public.save_player_settings(auth.uid(), false, 'mouse') $$,
  '42501', null, 'Anonymous Auth sessions cannot create settings');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","session_id":"00000000-0000-0000-0000-000000000011"}';
select is(public.save_player_profile(auth.uid(), 'Emma Larsson'), 'Emma Larsson', 'Players can recover a missing profile');
select results_eq($$ select sound_enabled, control_scheme from public.save_player_settings(auth.uid(), false, 'mouse') $$,
  $$ values (false, 'mouse'::text) $$, 'Players can recover missing settings');
reset role;

delete from auth.users where id = '00000000-0000-0000-0000-000000000001';
select is_empty($$ select user_id from public.profiles where user_id = '00000000-0000-0000-0000-000000000001'
  union all select user_id from public.player_settings where user_id = '00000000-0000-0000-0000-000000000001'
  union all select user_id from public.race_results where user_id = '00000000-0000-0000-0000-000000000001' $$,
  'Deleting an account removes its game data');

select * from finish();
rollback;

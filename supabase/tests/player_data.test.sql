begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'one@example.test'),
  ('00000000-0000-0000-0000-000000000002', 'two@example.test');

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

set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'Guests cannot read profiles');
select throws_ok('select * from public.player_settings', '42501', null, 'Guests cannot read settings');
select throws_ok('select * from public.race_results', '42501', null, 'Guests cannot read results');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","session_id":"00000000-0000-0000-0000-000000000011"}';

select results_eq('select user_id from public.profiles',
  $$ values ('00000000-0000-0000-0000-000000000001'::uuid) $$, 'Only the owner can read a profile');
select results_eq('select user_id from public.player_settings',
  $$ values ('00000000-0000-0000-0000-000000000001'::uuid) $$, 'Only the owner can read settings');
select results_eq('select time_ms from public.race_results', 'values (12000)', 'Only the owner can read results');
update public.profiles set display_name = 'Driver';
update public.player_settings set sound_enabled = false;
select results_eq('select display_name from public.profiles',
  $$ values ('Driver'::text) $$, 'Players can edit their own display name');
select results_eq('select sound_enabled from public.player_settings',
  'values (false)', 'Players can edit their own settings');

update public.profiles set display_name = 'Other driver' where user_id = '00000000-0000-0000-0000-000000000002';
update public.player_settings set sound_enabled = false where user_id = '00000000-0000-0000-0000-000000000002';
select throws_ok('insert into public.profiles (user_id) values (auth.uid())',
  '42501', null, 'Players cannot create profiles directly');
select throws_ok('insert into public.player_settings (user_id) values (auth.uid())',
  '42501', null, 'Players cannot create settings directly');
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
select results_eq('select display_name from public.profiles', 'values (null::text)', 'The second player kept their profile');
select results_eq('select sound_enabled from public.player_settings', 'values (true)', 'The second player kept their settings');
reset role;

delete from auth.users where id = '00000000-0000-0000-0000-000000000001';
select is_empty($$ select user_id from public.profiles where user_id = '00000000-0000-0000-0000-000000000001'
  union all select user_id from public.player_settings where user_id = '00000000-0000-0000-0000-000000000001'
  union all select user_id from public.race_results where user_id = '00000000-0000-0000-0000-000000000001' $$,
  'Deleting an account removes its game data');

select * from finish();
rollback;

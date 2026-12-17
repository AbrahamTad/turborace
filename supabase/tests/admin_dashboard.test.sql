begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(42);

insert into auth.users (id, email, email_confirmed_at, created_at, raw_user_meta_data)
values
  ('20000000-0000-0000-0000-000000000001', 'mikael.holm@example.test', now(), now(), '{}'),
  ('20000000-0000-0000-0000-000000000002', 'sara.nilsson@example.test', now(), now(), '{"role":"admin"}'),
  ('20000000-0000-0000-0000-000000000003', 'nora.lind@example.test', null, now(), '{}'),
  ('20000000-0000-0000-0000-000000000004', 'leo.ek@example.test', now(), now(), '{}'),
  ('20000000-0000-0000-0000-000000000005', 'maja.berg@example.test', now(), now(), '{}');
update auth.users set is_anonymous = true where id = '20000000-0000-0000-0000-000000000005';

insert into auth.sessions (id, user_id)
select id, id from auth.users where id in (
  '20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002',
  '20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004',
  '20000000-0000-0000-0000-000000000005'
);
insert into auth.sessions (id, user_id, not_after)
values ('20000000-0000-0000-0000-000000000011',
  '20000000-0000-0000-0000-000000000001', now() - interval '1 minute');
insert into private.admin_users values
  ('20000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000005');
update public.profiles p set display_name = names.display_name
from (values
  ('20000000-0000-0000-0000-000000000001'::uuid, 'Mikael Holm'),
  ('20000000-0000-0000-0000-000000000002'::uuid, 'Sara Nilsson'),
  ('20000000-0000-0000-0000-000000000003'::uuid, 'Nora Lind'),
  ('20000000-0000-0000-0000-000000000004'::uuid, 'Leo Ek')
) names(user_id, display_name) where p.user_id = names.user_id;
insert into public.race_results (user_id, time_ms)
values ('20000000-0000-0000-0000-000000000002', 15000);

set local role anon;
select throws_ok('select * from public.admin_list_players()', '42501', null, 'Guests cannot list accounts');
select throws_ok($$ select public.admin_manage_player(null, 'delete', null, 'DELETE') $$,
  '42501', null, 'Guests cannot use moderation');
reset role;

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000002","session_id":"20000000-0000-0000-0000-000000000002","user_metadata":{"role":"admin"}}';
select throws_ok('select * from public.admin_list_players()', '42501', null, 'Editable metadata grants no Admin access');
select throws_ok($$ select public.admin_manage_player(auth.uid(), 'restrict', auth.uid()) $$,
  '42501', null, 'Players cannot use moderation');
select throws_ok('insert into private.admin_users values (auth.uid())',
  '42501', null, 'Players cannot promote themselves');
select throws_ok('select * from private.admin_audit_log',
  '42501', null, 'Players cannot read audit entries');
select throws_ok('select encrypted_password from auth.users',
  '42501', null, 'Players cannot read Auth credentials');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000001","session_id":"20000000-0000-0000-0000-000000000002"}';
select throws_ok('select * from public.admin_list_players()', '42501', null, 'The session must belong to the Admin');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000001","session_id":"20000000-0000-0000-0000-000000000099"}';
select throws_ok('select * from public.admin_list_players()', '42501', null, 'A stale Admin session is rejected');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000001","session_id":"20000000-0000-0000-0000-000000000011"}';
select throws_ok('select * from public.admin_list_players()', '42501', null, 'An expired Admin session is rejected');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000003","session_id":"20000000-0000-0000-0000-000000000003"}';
select throws_ok('select * from public.admin_list_players()', '42501', null, 'Admin membership requires a verified email');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000005","session_id":"20000000-0000-0000-0000-000000000005"}';
select throws_ok('select * from public.admin_list_players()', '42501', null, 'Anonymous Auth users cannot use Admin membership');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000001","session_id":"20000000-0000-0000-0000-000000000001"}';
select results_eq($$ select email, display_name, email_verified, restricted, is_admin
  from public.admin_list_players('SARA NILSSON') $$,
  $$ values ('sara.nilsson@example.test'::text, 'Sara Nilsson'::text, true, false, false) $$,
  'Admin can search for and view a player profile');
select is((select user_id from public.admin_list_accounts('SARA.NILSSON@EXAMPLE.TEST')),
  '20000000-0000-0000-0000-000000000002'::uuid, 'Dashboard searches by email');
select is((select display_name from public.admin_list_accounts('20000000-0000-0000-0000-000000000002')),
  'Sara Nilsson', 'Dashboard searches by UUID');
select is((select email_verified from public.admin_list_players('nora.lind')), false, 'Admin can see verification status');
select is((select is_admin from public.admin_list_players('mikael.holm@example.test')
  where email = 'mikael.holm@example.test'), true, 'Admin can see membership');
select is_empty($$ select * from public.admin_list_players('%') $$, 'Search treats percent as a literal');
select throws_ok('select encrypted_password from auth.users',
  '42501', null, 'Admins cannot read credentials directly');
select throws_ok($$ select public.admin_manage_player('20000000-0000-0000-0000-000000000002', 'delete', null, 'DELETE') $$,
  '22023', 'Confirm the target account', 'Delete requires matching target confirmation');
select throws_ok($$ select public.admin_manage_player(
  '20000000-0000-0000-0000-000000000002', 'delete', '20000000-0000-0000-0000-000000000002') $$,
  '22023', 'Type DELETE to confirm account deletion', 'Delete requires text confirmation even when the target matches');
select throws_ok($$ select public.admin_manage_player(
  '20000000-0000-0000-0000-000000000002', 'delete', '20000000-0000-0000-0000-000000000002', 'delete') $$,
  '22023', 'Type DELETE to confirm account deletion', 'Delete requires the exact confirmation text');
select throws_ok($$ select public.admin_manage_player(auth.uid(), 'delete', auth.uid(), 'DELETE') $$,
  '42501', null, 'An Admin cannot delete their own account');

select lives_ok($$ select public.admin_manage_player(
  '20000000-0000-0000-0000-000000000002', 'restrict', '20000000-0000-0000-0000-000000000002') $$,
  'Admin can restrict a Player');
select is((select restricted from public.admin_list_players('sara.nilsson@example.test')), true, 'Restricted status is visible');
select lives_ok($$ select public.admin_manage_player(
  '20000000-0000-0000-0000-000000000002', 'restrict', '20000000-0000-0000-0000-000000000002') $$,
  'Repeating a restriction succeeds safely');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000002","session_id":"20000000-0000-0000-0000-000000000002"}';
select is_empty('select * from public.profiles', 'A restricted Player cannot read their profile');
select is_empty('select * from public.player_settings', 'A restricted Player cannot read their settings');
select is_empty('select * from public.race_results', 'A restricted Player cannot read their results');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000001","session_id":"20000000-0000-0000-0000-000000000001"}';
select lives_ok($$ select public.admin_manage_player(
  '20000000-0000-0000-0000-000000000002', 'unrestrict', '20000000-0000-0000-0000-000000000002') $$,
  'Admin can unrestrict a Player');
select is((select restricted from public.admin_list_players('sara.nilsson@example.test')), false, 'Restriction is cleared');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000002","session_id":"20000000-0000-0000-0000-000000000002"}';
select is_empty('select * from public.profiles', 'The old session stays revoked after unrestriction');

reset role;
select is_empty($$ select id from auth.sessions where user_id = '20000000-0000-0000-0000-000000000002' $$,
  'Restriction removes Auth sessions');
insert into private.admin_users values ('20000000-0000-0000-0000-000000000004');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000001","session_id":"20000000-0000-0000-0000-000000000001"}';
select throws_ok($$ select public.admin_manage_player(auth.uid(), 'delete', auth.uid(), 'DELETE') $$,
  '42501', null, 'Admins cannot delete themselves');
select throws_ok($$ select public.admin_manage_player(
  '20000000-0000-0000-0000-000000000004', 'restrict', '20000000-0000-0000-0000-000000000004') $$,
  '42501', null, 'An Admin cannot restrict another Admin');
select throws_ok($$ select public.admin_manage_player(
  '20000000-0000-0000-0000-000000000004', 'delete', '20000000-0000-0000-0000-000000000004', 'DELETE') $$,
  '42501', null, 'An Admin cannot delete another Admin');
select lives_ok($$ select public.admin_manage_player(
  '20000000-0000-0000-0000-000000000002', 'delete', '20000000-0000-0000-0000-000000000002', 'DELETE') $$,
  'Admin can delete a Player');
select is_empty($$ select * from public.admin_list_players('sara.nilsson@example.test') $$, 'Deleted account leaves the list');

set local request.jwt.claims =
  '{"sub":"20000000-0000-0000-0000-000000000004","session_id":"20000000-0000-0000-0000-000000000004"}';
select lives_ok('select * from public.admin_list_players()', 'Protected Admin keeps access');
reset role;

select is_empty($$ select id from auth.users where id = '20000000-0000-0000-0000-000000000002'
  union all select user_id from public.profiles where user_id = '20000000-0000-0000-0000-000000000002'
  union all select user_id from public.player_settings where user_id = '20000000-0000-0000-0000-000000000002'
  union all select user_id from public.race_results where user_id = '20000000-0000-0000-0000-000000000002' $$,
  'Deletion removes Auth and associated game data');
select results_eq($$ select action from private.admin_audit_log
  where actor_user_id = '20000000-0000-0000-0000-000000000001'
    and target_user_id = '20000000-0000-0000-0000-000000000002' order by id $$,
  $$ values ('restrict'::text), ('unrestrict'::text), ('delete'::text) $$,
  'Successful changes are audited once and the log survives deletion');
select throws_ok($$ delete from auth.users where id = '20000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'Direct Auth deletion also respects existing Admin membership');

select * from finish();
rollback;

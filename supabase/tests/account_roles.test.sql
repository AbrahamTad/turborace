begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(53);

insert into auth.users (id, email, email_confirmed_at, created_at, raw_user_meta_data)
values
  ('35000000-0000-0000-0000-000000000001', 'elias.lund@example.test', now(), now(), '{}'),
  ('35000000-0000-0000-0000-000000000002', 'alma.sand@example.test', now(), now(), '{}'),
  ('35000000-0000-0000-0000-000000000003', 'adam.vik@example.test', now(), now(), '{"role":"owner"}'),
  ('35000000-0000-0000-0000-000000000004', 'freja.ek@example.test', null, now(), '{}'),
  ('35000000-0000-0000-0000-000000000005', 'vera.dahl@example.test', now(), now(), '{}');

update public.profiles p set display_name = names.display_name
from (values
  ('35000000-0000-0000-0000-000000000001'::uuid, 'Elias Lund'),
  ('35000000-0000-0000-0000-000000000002'::uuid, 'Alma Sand'),
  ('35000000-0000-0000-0000-000000000003'::uuid, 'Adam Vik'),
  ('35000000-0000-0000-0000-000000000004'::uuid, 'Freja Ek'),
  ('35000000-0000-0000-0000-000000000005'::uuid, 'Vera Dahl')
) names(user_id, display_name) where p.user_id = names.user_id;

insert into auth.sessions (id, user_id)
select id, id from auth.users where id::text like '35000000-0000-0000-0000-00000000000%';
insert into private.admin_users (user_id) values ('35000000-0000-0000-0000-000000000002');
insert into public.race_results (user_id, time_ms)
values ('35000000-0000-0000-0000-000000000003', 15000), ('35000000-0000-0000-0000-000000000005', 20000);

select ok(not has_function_privilege('authenticated', 'private.bootstrap_owner(uuid,text)', 'execute'),
  'Authenticated cannot bootstrap an Owner');
select ok(not has_function_privilege('service_role', 'private.bootstrap_owner(uuid,text)', 'execute'),
  'Service API credentials cannot run bootstrap');
select throws_ok($$ select private.bootstrap_owner('35000000-0000-0000-0000-000000000001', 'wrong@example.test') $$,
  '22023', null, 'Bootstrap verifies both email and UUID');
select throws_ok($$ select private.bootstrap_owner('35000000-0000-0000-0000-000000000004', 'freja.ek@example.test') $$,
  '22023', null, 'Bootstrap requires verified email');
select is(private.bootstrap_owner('35000000-0000-0000-0000-000000000001', 'elias.lund@example.test'),
  '35000000-0000-0000-0000-000000000001'::uuid, 'Operator can bootstrap one verified Owner');
select throws_ok($$ select private.bootstrap_owner('35000000-0000-0000-0000-000000000002', 'alma.sand@example.test') $$,
  'PT409', null, 'A second bootstrap cannot add another Owner');
select throws_ok($$ update private.admin_users set role = 'admin' where role = 'owner' $$,
  'PT409', null, 'Last Owner cannot be demoted');
select throws_ok($$ delete from private.admin_users where role = 'owner' $$,
  'PT409', null, 'Last Owner membership cannot be removed');
select throws_ok($$ delete from auth.users where id = '35000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'Direct Auth deletion protects the Owner');
select throws_ok($$ update auth.users set deleted_at = now() where id = '35000000-0000-0000-0000-000000000001' $$,
  'PT409', null, 'Auth soft-delete protects the Owner');
select throws_ok($$ update auth.users set banned_until = now() + interval '1 day'
  where id = '35000000-0000-0000-0000-000000000001' $$,
  'PT409', null, 'Direct restriction protects the Owner');

set local role anon;
select throws_ok('select public.current_account_role()', '42501', null, 'Guests cannot call role RPC');
select throws_ok('select * from public.admin_list_accounts()', '42501', null, 'Guests cannot see accounts');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000003","session_id":"35000000-0000-0000-0000-000000000003","user_metadata":{"role":"owner"}}';
select is(public.current_account_role(), 'player', 'Editable JWT metadata has no effect');
select throws_ok('select * from public.admin_list_accounts()', '42501', null, 'Player cannot see Admin tools');
select throws_ok($$ select public.admin_set_account_role(auth.uid(), 'player', 'admin', 'CHANGE ROLE') $$,
  '42501', null, 'Player cannot promote themselves');
select throws_ok($$ select public.admin_manage_player(auth.uid(), 'clear_results', auth.uid(), 'CLEAR RESULTS') $$,
  '42501', null, 'Player cannot run Admin moderation');

set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000002","session_id":"35000000-0000-0000-0000-000000000002"}';
select is(public.current_account_role(), 'admin', 'Existing Admin membership is preserved');
select is((select count(*) from public.admin_list_accounts('', 0, 'owner', 'active')), 1::bigint,
  'Role and status filters compose');
select throws_ok('select * from public.admin_list_activity()', '42501', null, 'Admin cannot view Owner audit history');
select throws_ok($$ select public.admin_set_account_role(auth.uid(), 'admin', 'owner', 'CHANGE ROLE') $$,
  '42501', null, 'Admin cannot become Owner');
select throws_ok($$ select public.admin_set_account_role('35000000-0000-0000-0000-000000000001',
  'owner', 'player', 'CHANGE ROLE') $$, '42501', null, 'Admin cannot demote Owner');
select throws_ok($$ select public.admin_manage_player('35000000-0000-0000-0000-000000000001',
  'delete', '35000000-0000-0000-0000-000000000001', 'DELETE') $$,
  '42501', null, 'Admin cannot delete Owner');
select throws_ok($$ select public.admin_manage_player('35000000-0000-0000-0000-000000000003',
  'clear_results', '35000000-0000-0000-0000-000000000003', 'CLEAR') $$,
  '22023', null, 'Admin must explicitly confirm clearing game data');
select lives_ok($$ select public.admin_manage_player('35000000-0000-0000-0000-000000000003',
  'clear_results', '35000000-0000-0000-0000-000000000003', 'CLEAR RESULTS') $$,
  'Admin can moderate Player race results');
select is_empty('select * from public.profiles where user_id <> auth.uid()', 'Admin stays subject to profile RLS');
select throws_ok($$ select public.save_player_profile('35000000-0000-0000-0000-000000000003', 'New name') $$,
  '42501', null, 'Admin cannot save another account’s profile');

set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000001","session_id":"35000000-0000-0000-0000-000000000001"}';
select is(public.current_account_role(), 'owner', 'Owner role is returned to the current account');
select throws_ok($$ select public.admin_set_account_role(auth.uid(), 'admin', 'player', 'CHANGE ROLE') $$,
  '42501', null, 'Owner cannot demote their own account');
select throws_ok($$ select public.admin_manage_player(auth.uid(), 'restrict', auth.uid()) $$,
  '42501', null, 'Owner cannot restrict their own account');
select throws_ok($$ select public.admin_set_account_role('35000000-0000-0000-0000-000000000003',
  'player', 'admin', '') $$, '22023', null, 'Role changes require explicit confirmation');
select throws_ok($$ select public.admin_set_account_role('35000000-0000-0000-0000-000000000004',
  'player', 'admin', 'CHANGE ROLE') $$, 'PT409', null, 'Unverified Player cannot become Admin');
select lives_ok($$ select public.admin_set_account_role('35000000-0000-0000-0000-000000000003',
  'player', 'admin', 'CHANGE ROLE') $$, 'Owner can promote a Player');
select throws_ok($$ select public.admin_set_account_role('35000000-0000-0000-0000-000000000003',
  'player', 'admin', 'CHANGE ROLE') $$, 'PT409', null, 'Stale role confirmation cannot overwrite a change');
set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000003","session_id":"35000000-0000-0000-0000-000000000003"}';
select is(public.current_account_role(), 'admin', 'Promotion takes effect in the same session');
select lives_ok('select * from public.admin_list_accounts()', 'Promoted account can use Admin tooling');

set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000001","session_id":"35000000-0000-0000-0000-000000000001"}';
select lives_ok($$ select public.admin_set_account_role('35000000-0000-0000-0000-000000000003',
  'admin', 'player', 'CHANGE ROLE') $$, 'Owner can demote Admin');
set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000003","session_id":"35000000-0000-0000-0000-000000000003"}';
select is(public.current_account_role(), 'player', 'Demotion takes effect in the same session');
select throws_ok('select * from public.admin_list_accounts()', '42501', null, 'Demoted session immediately loses privilege');
select isnt_empty('select * from public.player_settings', 'Demoted account retains its own settings access');

set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000001","session_id":"35000000-0000-0000-0000-000000000001"}';
select lives_ok($$ select public.admin_manage_player('35000000-0000-0000-0000-000000000002',
  'restrict', '35000000-0000-0000-0000-000000000002') $$, 'Owner can restrict Admin');
select is((select count(*) from public.admin_list_accounts('alma.sand', 0, 'admin', 'restricted')),
  1::bigint, 'Restricted Admin appears in filtered accounts');
set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000002","session_id":"35000000-0000-0000-0000-000000000002"}';
select is(public.current_account_role(), null, 'Restricted session is no longer active');
select throws_ok('select * from public.admin_list_accounts()', '42501', null, 'Restricted session cannot list accounts');
select is_empty('select * from public.player_settings', 'Restricted session cannot read settings');
select throws_ok($$ select public.save_player_settings(auth.uid(), true, 'keyboard') $$,
  '42501', null, 'Restricted session cannot reset settings');

set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000001","session_id":"35000000-0000-0000-0000-000000000001"}';
select lives_ok($$ select public.admin_manage_player('35000000-0000-0000-0000-000000000002',
  'unrestrict', '35000000-0000-0000-0000-000000000002') $$, 'Owner can unrestrict Admin');
select throws_ok($$ select public.admin_manage_player('35000000-0000-0000-0000-000000000005',
  'delete', '35000000-0000-0000-0000-000000000005', 'delete') $$, '22023', null, 'Delete requires exact confirmation');
select lives_ok($$ select public.admin_manage_player('35000000-0000-0000-0000-000000000005',
  'delete', '35000000-0000-0000-0000-000000000005', 'DELETE') $$, 'Owner can delete an eligible account');
select results_eq($$ select action, previous_role, new_role from public.admin_list_activity()
  where target_user_id = '35000000-0000-0000-0000-000000000003' order by id $$,
  $$ values ('clear_results'::text, null::text, null::text), ('promote', 'player', 'admin'), ('demote', 'admin', 'player') $$,
  'Audit shows the previous and new roles and records moderation');
select isnt_empty($$ select id from public.admin_list_activity() where action = 'delete'
  and target_user_id = '35000000-0000-0000-0000-000000000005' $$, 'Deleted account stays in the activity log');

set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000002","session_id":"35000000-0000-0000-0000-000000000002"}';
select throws_ok('select * from public.admin_list_accounts()', '42501', null, 'Unrestriction cannot resurrect an old session');
reset role;
select is_empty($$ select id from auth.users where id = '35000000-0000-0000-0000-000000000005'
  union all select user_id from public.race_results where user_id in
    ('35000000-0000-0000-0000-000000000003', '35000000-0000-0000-0000-000000000005') $$,
  'Moderation removes recorded results and deletion removes Auth user');

select * from finish();
rollback;

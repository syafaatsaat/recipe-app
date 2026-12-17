-- demo account: reads work, every write is refused, and the account can't be changed.
-- Run: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create function pg_temp.as_user(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

insert into auth.users (id, email, encrypted_password) values
  ('dddddddd-8888-0000-0000-000000000000', 'demo@test.local', 'x'),
  ('eeeeeeee-8888-0000-0000-000000000000', 'real@test.local', 'x');
-- set up as the owner, before the account becomes a demo
insert into recipes (id, owner_id, title, source_type)
  values ('dddddddd-8888-0000-0000-00000000000a', 'dddddddd-8888-0000-0000-000000000000', 'Demo cake', 'manual');
insert into storage.objects (bucket_id, name)
  values ('photos', 'dddddddd-8888-0000-0000-000000000000/11111111-0000-4000-8000-000000000000/full');
insert into demo_accounts (user_id) values ('dddddddd-8888-0000-0000-000000000000');

select pg_temp.as_user('dddddddd-8888-0000-0000-000000000000');
select is((select public.is_demo_user()), true, 'the demo user is recognised');
select is((select count(*)::int from recipes), 1, 'the demo can read its recipes');
select is((select count(*)::int from storage.objects where bucket_id = 'photos'), 1, 'and its photos');
select throws_ok($$ select count(*) from demo_accounts $$, '42501', null, 'but not the demo list');
select throws_ok($$ insert into recipes (owner_id, title, source_type)
  values ('dddddddd-8888-0000-0000-000000000000', 'New', 'manual') $$, '42501', null, 'the demo can''t add a recipe');
update recipes set title = 'Defaced';
select is((select title from recipes), 'Demo cake', 'or change one');
delete from recipes;
select is((select count(*)::int from recipes), 1, 'or delete one');
select throws_ok($$ insert into recipe_versions (recipe_id, version_no, snapshot)
  values ('dddddddd-8888-0000-0000-00000000000a', 2, '{}') $$, '42501', null, 'or save a version');
select throws_ok($$ insert into import_jobs (owner_id, method, status)
  values ('dddddddd-8888-0000-0000-000000000000', 'paste', 'ok') $$, '42501', null, 'or start an import');
select throws_ok($$ insert into pans (owner_id, label, shape, diameter_cm)
  values ('dddddddd-8888-0000-0000-000000000000', 'Mine', 'round', 10) $$, '42501', null, 'or add a pan');
select throws_ok($$ insert into storage.objects (bucket_id, name)
  values ('photos', 'dddddddd-8888-0000-0000-000000000000/22222222-0000-4000-8000-000000000000/full') $$,
  '42501', null, 'or upload a photo');
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where bucket_id = 'photos';
reset role;
select is((select count(*)::int from storage.objects where bucket_id = 'photos' and name like 'dddddddd-8888%'), 1, 'or delete one');

select pg_temp.as_user('eeeeeeee-8888-0000-0000-000000000000');
select is((select public.is_demo_user()), false, 'a real account isn''t a demo');
select lives_ok($$ insert into recipes (owner_id, title, source_type)
  values ('eeeeeeee-8888-0000-0000-000000000000', 'Mine', 'manual') $$, 'and still writes');

reset role;
select throws_ok($$ update auth.users set encrypted_password = 'y' where id = 'dddddddd-8888-0000-0000-000000000000' $$,
  '42501', null, 'the demo''s password can''t be changed');
select lives_ok($$ update auth.users set last_sign_in_at = now() where id = 'dddddddd-8888-0000-0000-000000000000' $$,
  'but it can sign in');

select * from finish();
rollback;

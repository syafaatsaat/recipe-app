-- The public demo account is read-only (doc §3.13). The login is shared, so the database
-- itself refuses a demo user's writes, however the request arrives (the app, or the
-- Supabase API called directly with the demo session).

-- Which users are demo accounts. No privileges for anon/authenticated: only the definer
-- function below and the owner (postgres, the seed script) read or write it.
create table demo_accounts (
  user_id uuid primary key references auth.users on delete cascade
);
alter table demo_accounts enable row level security;

create function public.is_demo_user() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.demo_accounts where user_id = (select auth.uid()))
$$;
revoke execute on function public.is_demo_user() from public, anon;
grant execute on function public.is_demo_user() to authenticated;

-- Restrictive policies are ANDed with the owner policies from 001, so for a demo user
-- every write fails RLS (42501) while reads are unchanged.
do $$
declare
  t text;
begin
  foreach t in array array[
    'ingredients', 'pans', 'recipes', 'recipe_sections', 'recipe_ingredients',
    'recipe_steps', 'recipe_images', 'import_jobs'
  ] loop
    execute format('create policy %I on %I as restrictive for insert to authenticated with check (not (select public.is_demo_user()))', t || '_demo_no_insert', t);
    execute format('create policy %I on %I as restrictive for update to authenticated using (not (select public.is_demo_user())) with check (not (select public.is_demo_user()))', t || '_demo_no_update', t);
    execute format('create policy %I on %I as restrictive for delete to authenticated using (not (select public.is_demo_user()))', t || '_demo_no_delete', t);
  end loop;
end $$;

create policy profiles_demo_no_update on profiles as restrictive for update to authenticated
  using (not (select public.is_demo_user())) with check (not (select public.is_demo_user()));
create policy recipe_versions_demo_no_insert on recipe_versions as restrictive for insert to authenticated
  with check (not (select public.is_demo_user()));

-- photos: no uploads or deletes for the demo (reads stay, through photos_select_own)
create policy photos_demo_no_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'photos' or not (select public.is_demo_user()));
create policy photos_demo_no_delete on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'photos' or not (select public.is_demo_user()));

-- A visitor holding the demo session could change its password, email or phone through
-- the Auth API and lock everyone else out. Sign-ins (last_sign_in_at, tokens) still work.
-- The seed script takes the user out of demo_accounts before it updates the account.
create function public.demo_account_locked() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.demo_accounts where user_id = old.id) and (
    new.encrypted_password is distinct from old.encrypted_password
    or new.email is distinct from old.email
    or new.email_change is distinct from old.email_change
    or new.phone is distinct from old.phone
    or new.phone_change is distinct from old.phone_change
  ) then
    raise exception 'The demo account can''t be changed.' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke execute on function public.demo_account_locked() from public, anon, authenticated;

create trigger demo_account_locked
  before update on auth.users
  for each row execute function public.demo_account_locked();

-- Copies the name typed on the signup form into public.profiles.full_name.
-- The app sends it as user metadata: supabase.auth.signUp({ options: { data: { full_name } } }).
--
-- Safe to run more than once. It only replaces the function body, so the
-- on_auth_user_created trigger keeps working as before.
-- Rename this file to match your next migration number if 004 is already used.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    'customer'  -- never read the role from user metadata, or anyone could sign up as admin
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

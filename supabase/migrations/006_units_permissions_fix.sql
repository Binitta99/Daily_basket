-- =====================================================================
-- 006_units_permissions_fix.sql
-- Lets the app (Data API) read the units table.
-- New tables created in the SQL Editor may not be granted to the API
-- roles, so the frontend gets "permission denied" and an empty list.
-- Safe to run more than once.
-- =====================================================================

grant usage on schema public to anon, authenticated;

-- everyone can read units; row-level security still limits writes to admins
grant select on public.units to anon, authenticated;
grant insert, update, delete on public.units to authenticated;

-- make sure the RLS policies exist (same as 005)
alter table public.units enable row level security;

drop policy if exists "public reads units" on public.units;
create policy "public reads units" on public.units
  as permissive for select to anon, authenticated using (true);

drop policy if exists "admin manages units" on public.units;
create policy "admin manages units" on public.units
  as permissive for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- make sure the units are really there
insert into public.units (code, label, allow_decimal, sort_order) values
  ('g',     'g',     true,  1),
  ('kg',    'kg',    true,  2),
  ('ml',    'ml',    true,  3),
  ('l',     'L',     true,  4),
  ('pcs',   'pcs',   false, 5),
  ('dozen', 'dozen', false, 6),
  ('pack',  'pack',  false, 7)
on conflict (code) do nothing;

-- refresh the API schema cache
notify pgrst, 'reload schema';

-- quick check: should return 7 rows
select * from public.units order by sort_order;

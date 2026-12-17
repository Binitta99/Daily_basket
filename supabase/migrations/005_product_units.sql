-- =====================================================================
-- 005_product_units.sql
-- Fixed unit list (dropdown) + numeric-only quantity for products.
-- Safe to run more than once. Run in Supabase -> SQL Editor.
-- =====================================================================

-- 1. Master list of allowed units ---------------------------------------
create table if not exists public.units (
  code          text primary key,                 -- stored value, e.g. 'ml'
  label         text not null,                    -- shown to customers, e.g. 'ml', 'L'
  allow_decimal boolean not null default true,    -- false for pcs / dozen / pack
  sort_order    integer not null default 0,
  is_active     boolean not null default true,
  constraint units_code_format check (code ~ '^[a-z]+$')
);

insert into public.units (code, label, allow_decimal, sort_order) values
  ('g',     'g',     true,  1),
  ('kg',    'kg',    true,  2),
  ('ml',    'ml',    true,  3),
  ('l',     'L',     true,  4),
  ('pcs',   'pcs',   false, 5),
  ('dozen', 'dozen', false, 6),
  ('pack',  'pack',  false, 7)
on conflict (code) do update
  set label = excluded.label,
      allow_decimal = excluded.allow_decimal,
      sort_order = excluded.sort_order;

alter table public.units enable row level security;

drop policy if exists "public reads units" on public.units;
create policy "public reads units" on public.units
  as permissive for select to anon, authenticated using (true);

drop policy if exists "admin manages units" on public.units;
create policy "admin manages units" on public.units
  as permissive for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 2. New columns on products ---------------------------------------------
alter table public.products add column if not exists unit_value numeric(10,3);
alter table public.products add column if not exists unit_type  text;

alter table public.products drop constraint if exists products_unit_type_fkey;
alter table public.products
  add constraint products_unit_type_fkey
  foreign key (unit_type) references public.units(code)
  on update cascade on delete restrict;

alter table public.products drop constraint if exists products_unit_value_check;
alter table public.products
  add constraint products_unit_value_check
  check (unit_value is null or (unit_value > 0 and unit_value <= 100000));

-- both set together, or both empty (empty only for old rows not converted yet)
alter table public.products drop constraint if exists products_unit_pair_check;
alter table public.products
  add constraint products_unit_pair_check
  check ((unit_value is null) = (unit_type is null));

-- 3. Convert existing text units like '500 ml', '1 L', '12 pcs' -----------
with parsed as (
  select p.id,
         (m)[1]::numeric as val,
         case lower((m)[2])
           when 'g' then 'g'   when 'gm' then 'g'  when 'gms' then 'g'
           when 'gram' then 'g' when 'grams' then 'g'
           when 'kg' then 'kg' when 'kgs' then 'kg'
           when 'kilo' then 'kg' when 'kilogram' then 'kg' when 'kilograms' then 'kg'
           when 'ml' then 'ml' when 'mls' then 'ml'
           when 'l' then 'l'   when 'ltr' then 'l' when 'lt' then 'l'
           when 'litre' then 'l' when 'liter' then 'l'
           when 'litres' then 'l' when 'liters' then 'l'
           when 'pc' then 'pcs' when 'pcs' then 'pcs'
           when 'piece' then 'pcs' when 'pieces' then 'pcs'
           when 'dozen' then 'dozen' when 'doz' then 'dozen'
           when 'pack' then 'pack' when 'packs' then 'pack'
           else null
         end as code
  from public.products p
  cross join lateral regexp_match(btrim(p.unit), '^([0-9]+(?:\.[0-9]+)?)\s*([A-Za-z]+)$') m
  where p.unit_type is null
)
update public.products p
   set unit_value = s.val,
       unit_type  = s.code
  from parsed s
 where p.id = s.id
   and s.code is not null
   and s.val > 0 and s.val <= 100000;

-- 4. Trigger: validate and build the display text ('500 ml') ----------------
create or replace function public.apply_product_unit()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
declare
  v_unit public.units%rowtype;
begin
  -- Old rows that could not be converted may keep their text until edited.
  if tg_op = 'UPDATE'
     and new.unit_value is not distinct from old.unit_value
     and new.unit_type  is not distinct from old.unit_type
     and new.unit_type is null then
    return new;
  end if;

  if new.unit_value is null or new.unit_type is null then
    raise exception 'Please enter the unit quantity and choose a unit';
  end if;

  select * into v_unit from public.units where code = new.unit_type and is_active;
  if not found then
    raise exception 'Unit "%" is not allowed. Choose one from the list', new.unit_type;
  end if;

  if new.unit_value <= 0 then
    raise exception 'Unit quantity must be greater than zero';
  end if;

  if not v_unit.allow_decimal and new.unit_value <> trunc(new.unit_value) then
    raise exception 'Unit quantity for % must be a whole number', v_unit.label;
  end if;

  -- the text shown everywhere in the app is always built from the two fields
  new.unit := trim_scale(new.unit_value)::text || ' ' || v_unit.label;
  return new;
end;
$function$;

drop trigger if exists trg_products_unit on public.products;
create trigger trg_products_unit
  before insert or update on public.products
  for each row execute function public.apply_product_unit();

-- 5. Lock it in once every row has been converted ---------------------------
do $$
declare
  v_left integer;
begin
  select count(*) into v_left from public.products where unit_type is null;
  if v_left = 0 then
    alter table public.products alter column unit_value set not null;
    alter table public.products alter column unit_type  set not null;
    raise notice 'All products converted. unit_value and unit_type are now required.';
  else
    raise notice '% product(s) have a unit text that could not be converted. Open each one in Manage products, pick the quantity and unit, and save. Then run this file again to make the fields required.', v_left;
  end if;
end $$;

-- To list any unconverted products:
--   select id, name, unit from public.products where unit_type is null;

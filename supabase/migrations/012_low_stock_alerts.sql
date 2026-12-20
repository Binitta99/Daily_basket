-- Low-stock alerts for the admin.
-- Whenever a product's stock goes from ABOVE 10 to 10 or below (for example
-- 11 -> 10 after a customer orders it), one row is written to low_stock_alerts.
-- A database trigger is used so EVERY way of changing stock is covered
-- (checkout, buy now, online payment, offline queue, admin "Update stock").
-- Safe to run more than once.

create table if not exists public.low_stock_alerts (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid references public.products(id) on delete cascade,
  product_name text not null,
  stock        int  not null,
  created_at   timestamptz not null default now()
);

alter table public.low_stock_alerts enable row level security;

-- Only admins can read alerts. Nobody writes from the app: the trigger does it.
drop policy if exists "Admins read low stock alerts" on public.low_stock_alerts;
create policy "Admins read low stock alerts"
  on public.low_stock_alerts for select
  using (public.is_admin());

-- The trigger function (runs with owner rights so it can insert past RLS).
create or replace function public.log_low_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 10 is the low-stock limit. Keep it equal to LOW_STOCK_THRESHOLD in the app.
  if old.stock > 10 and new.stock <= 10 then
    insert into public.low_stock_alerts (product_id, product_name, stock)
    values (new.id, new.name, new.stock);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_low_stock on public.products;
create trigger trg_low_stock
  after update of stock on public.products
  for each row execute function public.log_low_stock();

-- Lets the admin screen hear about alerts instantly.
do $$
begin
  alter publication supabase_realtime add table public.low_stock_alerts;
exception
  when duplicate_object then null;
end $$;

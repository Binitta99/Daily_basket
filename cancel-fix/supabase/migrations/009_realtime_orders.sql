-- Lets the Orders pages update by themselves when an order changes
-- (cancelled, status moved, refunded). Safe to run more than once.
-- Row Level Security still applies: customers only receive their own orders.
do $$
begin
  alter publication supabase_realtime add table public.orders;
exception
  when duplicate_object then null;
end $$;

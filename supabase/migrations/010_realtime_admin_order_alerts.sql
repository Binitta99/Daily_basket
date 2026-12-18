-- Lets the admin screen hear about new orders the moment they are inserted.
-- Safe to run more than once. Row Level Security still applies: only admins
-- (and each customer for their own orders) receive these events.
do $$
begin
  alter publication supabase_realtime add table public.orders;
exception
  when duplicate_object then null;
end $$;

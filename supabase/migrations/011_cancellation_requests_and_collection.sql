-- =====================================================================
-- 011_cancellation_requests_and_collection.sql
-- Run in the Supabase SQL editor AFTER 007, 008 and 010. Safe to re-run.
-- Run the WHOLE file once (paste it all, press Run).
--
-- PART A  Cancellation requests (confirmed / packed orders)
-- PART B  "Collection" numbers for the admin dashboard
--
-- A customer can cancel a PLACED order straight away (unchanged).
-- Once the order is CONFIRMED or PACKED, the customer can only REQUEST a
-- cancellation, and an admin approves or rejects it.
--
--   order_cancel_requests            -> one row per request
--   request_order_cancellation()     -> customer asks (confirmed / packed only)
--   admin_decide_cancellation()      -> admin approves (cancels the order) or rejects
--   two triggers on orders           -> an order with a pending request cannot move
--                                       forward, and a direct admin cancel closes it
--
-- Refunds are NOT automatic. After an approved cancel of an order paid online,
-- the order appears in the Refunds queue and the admin taps Refund.
--
-- PART B adds admin_collection_summary(): money collected (online / COD),
-- refunds, COD still to collect and COD delivered but not yet marked paid.
-- It also re-applies the permissions of the older money functions.
-- =====================================================================

begin;

-- =====================================================================
-- PART A  Cancellation requests
-- =====================================================================

-- 1. Requests table -----------------------------------------------------
create table if not exists public.order_cancel_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text null check (reason is null or char_length(reason) <= 300),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  admin_note text null check (admin_note is null or char_length(admin_note) <= 300),
  decided_by uuid null references auth.users (id),
  decided_at timestamptz null,
  created_at timestamptz not null default now()
);

-- only one open request per order
create unique index if not exists order_cancel_requests_one_pending_uidx
  on public.order_cancel_requests (order_id)
  where status = 'pending';

create index if not exists order_cancel_requests_order_idx
  on public.order_cancel_requests (order_id, created_at desc);

create index if not exists order_cancel_requests_user_idx
  on public.order_cancel_requests (user_id, created_at desc);

-- 2. Security: read-only from the app, written only by the functions below -
alter table public.order_cancel_requests enable row level security;

drop policy if exists "order_cancel_requests_select" on public.order_cancel_requests;
create policy "order_cancel_requests_select" on public.order_cancel_requests
  for select using (public.is_admin() or user_id = auth.uid());

revoke all on public.order_cancel_requests from anon, authenticated;
grant select on public.order_cancel_requests to authenticated;
grant all on public.order_cancel_requests to service_role;

-- 3. Customer: ask for a cancellation -----------------------------------
drop function if exists public.request_order_cancellation(uuid, text);

create function public.request_order_cancellation(
  p_order_id uuid,
  p_reason text default null
)
returns table (ret_request_id uuid, ret_order_no bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_reason text := nullif(btrim(p_reason), '');
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'Please tell us why you want to cancel';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'The reason must be 300 characters or fewer';
  end if;

  select * into v_order
    from public.orders
   where id = p_order_id and user_id = v_uid
   for update;

  if not found then
    raise exception 'Order not found';
  end if;

  if v_order.status::text = 'placed' then
    raise exception 'This order is not confirmed yet, so you can cancel it directly';
  end if;
  if v_order.status::text = 'cancelled' then
    raise exception 'This order is already cancelled';
  end if;
  if v_order.status::text not in ('confirmed', 'packed') then
    raise exception 'This order is already % and can no longer be cancelled',
      replace(v_order.status::text, '_', ' ');
  end if;

  if exists (select 1 from public.order_cancel_requests r
              where r.order_id = v_order.id and r.status = 'pending') then
    raise exception 'A cancellation request for this order is already waiting for approval';
  end if;
  if exists (select 1 from public.order_cancel_requests r
              where r.order_id = v_order.id and r.status = 'rejected') then
    raise exception 'Your cancellation request for this order was declined';
  end if;

  insert into public.order_cancel_requests (order_id, user_id, reason)
  values (v_order.id, v_uid, v_reason)
  returning id into v_id;

  return query select v_id, v_order.order_no;
end;
$$;

-- 4. Admin: approve (cancels the order) or reject -----------------------
drop function if exists public.admin_decide_cancellation(uuid, boolean, text);

create function public.admin_decide_cancellation(
  p_request_id uuid,
  p_approve boolean,
  p_note text default null
)
returns table (
  ret_request_id uuid,
  ret_order_id uuid,
  ret_order_no bigint,
  ret_decision text,
  ret_needs_refund boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.order_cancel_requests%rowtype;
  v_order public.orders%rowtype;
  v_note text := nullif(btrim(p_note), '');
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can decide cancellation requests';
  end if;

  if v_note is not null and char_length(v_note) > 300 then
    raise exception 'The note must be 300 characters or fewer';
  end if;

  select * into v_req
    from public.order_cancel_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'Request not found';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'This request was already %', v_req.status;
  end if;

  select * into v_order from public.orders where id = v_req.order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;

  if p_approve then
    if v_order.status::text not in ('confirmed', 'packed') then
      raise exception 'This order is already %, so it can no longer be cancelled. Reject the request instead',
        replace(v_order.status::text, '_', ' ');
    end if;

    -- stock is returned by the existing trigger on orders
    perform set_config(
      'app.status_note',
      'Cancelled by customer (approved by admin)'
        || case when v_req.reason is null then '' else ': ' || v_req.reason end,
      true);

    update public.orders set status = 'cancelled' where id = v_order.id;

    update public.order_cancel_requests
       set status = 'approved',
           admin_note = v_note,
           decided_by = auth.uid(),
           decided_at = now()
     where id = v_req.id;

    return query select v_req.id, v_order.id, v_order.order_no, 'approved'::text,
                        (v_order.payment_status = 'paid');
    return;
  end if;

  if v_note is null then
    raise exception 'Please add a short note for the customer';
  end if;

  update public.order_cancel_requests
     set status = 'rejected',
         admin_note = v_note,
         decided_by = auth.uid(),
         decided_at = now()
   where id = v_req.id;

  return query select v_req.id, v_order.id, v_order.order_no, 'rejected'::text, false;
end;
$$;

-- 5. Triggers on orders --------------------------------------------------
-- 5a. An order with a pending request cannot move forward (only be cancelled).
create or replace function public.guard_pending_cancel_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status
     and new.status::text <> 'cancelled'
     and exists (select 1 from public.order_cancel_requests r
                  where r.order_id = old.id and r.status = 'pending') then
    raise exception 'This order has a pending cancellation request. Approve or reject it first';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_guard_pending_cancel on public.orders;
create trigger orders_guard_pending_cancel
  before update of status on public.orders
  for each row execute function public.guard_pending_cancel_request();

-- 5b. If the order gets cancelled any other way, close the open request.
create or replace function public.close_cancel_requests_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status::text = 'cancelled' and old.status::text <> 'cancelled' then
    update public.order_cancel_requests
       set status = 'approved',
           admin_note = coalesce(admin_note, 'Order was cancelled'),
           decided_by = auth.uid(),
           decided_at = now()
     where order_id = new.id and status = 'pending';
  end if;
  return null;
end;
$$;

drop trigger if exists orders_close_cancel_requests on public.orders;
create trigger orders_close_cancel_requests
  after update of status on public.orders
  for each row execute function public.close_cancel_requests_on_cancel();

revoke all on function public.guard_pending_cancel_request() from public, anon, authenticated;
revoke all on function public.close_cancel_requests_on_cancel() from public, anon, authenticated;

-- 6. Permissions ---------------------------------------------------------
revoke all on function public.request_order_cancellation(uuid, text) from public, anon;
revoke all on function public.admin_decide_cancellation(uuid, boolean, text) from public, anon;
grant execute on function public.request_order_cancellation(uuid, text) to authenticated, service_role;
grant execute on function public.admin_decide_cancellation(uuid, boolean, text) to authenticated, service_role;


-- =====================================================================
-- PART B  Dashboard collection numbers
-- =====================================================================

-- 6b. One row with everything the dashboard needs (dates are IST).
--     "Collected" counts the day the payment was RECORDED, so cash only
--     appears once the admin marks the COD order as paid.
drop function if exists public.admin_collection_summary(date, date);

create function public.admin_collection_summary(
  p_from date default null,
  p_to date default null
)
returns table (
  col_online numeric,
  col_cod numeric,
  col_refunded numeric,
  col_payments bigint,
  col_cod_pending numeric,
  col_cod_unpaid_delivered numeric,
  col_cod_unpaid_orders bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_from date := coalesce(p_from, v_today);
  v_to date := coalesce(p_to, coalesce(p_from, v_today));
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can view this';
  end if;

  if v_to < v_from then
    raise exception 'The end date is before the start date';
  end if;

  return query
  select
    coalesce((select sum(op.amount)
                from public.order_payments op
                join public.orders o on o.id = op.order_id
               where op.kind = 'payment' and o.payment_method = 'razorpay'
                 and (op.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to), 0)::numeric,
    coalesce((select sum(op.amount)
                from public.order_payments op
                join public.orders o on o.id = op.order_id
               where op.kind = 'payment' and o.payment_method = 'cod'
                 and (op.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to), 0)::numeric,
    coalesce((select sum(op.amount)
                from public.order_payments op
               where op.kind = 'refund'
                 and (op.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to), 0)::numeric,
    coalesce((select count(*)
                from public.order_payments op
               where op.kind = 'payment'
                 and (op.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to), 0)::bigint,
    -- COD orders for these delivery dates whose money has not been recorded yet
    coalesce((select sum(o.total)
                from public.orders o
               where o.payment_method = 'cod' and o.payment_status = 'pending'
                 and o.status::text <> 'cancelled'
                 and o.delivery_date between v_from and v_to), 0)::numeric,
    -- ...of which the order is already DELIVERED (cash is with the delivery person)
    coalesce((select sum(o.total)
                from public.orders o
               where o.payment_method = 'cod' and o.payment_status = 'pending'
                 and o.status::text = 'delivered'
                 and o.delivery_date between v_from and v_to), 0)::numeric,
    coalesce((select count(*)
                from public.orders o
               where o.payment_method = 'cod' and o.payment_status = 'pending'
                 and o.status::text = 'delivered'
                 and o.delivery_date between v_from and v_to), 0)::bigint;
end;
$$;

revoke all on function public.admin_collection_summary(date, date) from public, anon;
grant execute on function public.admin_collection_summary(date, date) to authenticated, service_role;

-- 6c. Re-apply the permissions of the older admin money functions, in case
--     they were lost when functions were dropped and re-created earlier.
do $$
begin
  revoke all on function public.admin_money_summary(date, date) from public, anon;
  grant execute on function public.admin_money_summary(date, date) to authenticated, service_role;
exception when undefined_function then null;
end $$;

do $$
begin
  revoke all on function public.admin_refund_queue() from public, anon;
  grant execute on function public.admin_refund_queue() to authenticated, service_role;
exception when undefined_function then null;
end $$;

do $$
begin
  revoke all on table public.order_payments from anon;
  grant select on table public.order_payments to authenticated;
  grant all on table public.order_payments to service_role;
end $$;

commit;

-- 7. Live alerts for the admin (same idea as migration 010) --------------
do $$
begin
  alter publication supabase_realtime add table public.order_cancel_requests;
exception
  when duplicate_object then null;
end $$;

notify pgrst, 'reload schema';

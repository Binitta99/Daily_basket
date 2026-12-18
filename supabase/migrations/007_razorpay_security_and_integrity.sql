-- =====================================================================
-- 01_razorpay_security_and_integrity.sql
-- Run this FIRST in the Supabase SQL editor. Safe to re-run.
--
-- 1. Locks down "internal" functions so only the service role (your edge
--    functions) can call them. This is critical: by default Supabase lets
--    every signed-in user call every function in `public` through the API.
--    Without this, any customer could call record_order_refund(),
--    customer_cancel_order(<someone else's uid>), finalize_checkout_session()
--    etc. directly.
-- 2. Adds unique indexes so the browser callback and the webhook can never
--    create the same order or ledger row twice.
-- 3. Updates admin_mark_paid / admin_mark_payment_failed /
--    admin_refund_payment so they cannot touch Razorpay orders.
--
-- NOTE: is_admin() and is_shop_admin() are deliberately NOT revoked, because
-- your RLS policies call them (including for the anon role on products).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1a. Internal functions: service_role only
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in (
         'create_order_for_user',
         'customer_cancel_order',
         'finalize_checkout_session',
         'mark_session_refunded',
         'record_order_refund',
         'record_razorpay_failure',
         'record_razorpay_payment',
         'cancel_unpaid_razorpay_orders',
         'expire_checkout_sessions'
       )
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
    execute format('grant execute on function %s to service_role', r.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 1b. Client functions: signed-in users only (no anon, no PUBLIC)
-- ---------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in (
         'add_stock', 'adjust_stock', 'reduce_stock', 'product_stock_history',
         'admin_mark_paid', 'admin_mark_payment_failed', 'admin_order_counts',
         'admin_packing_list', 'admin_payment_summary', 'admin_refund_payment',
         'admin_set_order_status',
         'buy_now', 'checkout_cart', 'place_order',
         'cancel_checkout_session', 'cancel_order',
         'reorder_to_cart', 'set_cart_item', 'start_online_checkout'
       )
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2. Idempotency / duplicate protection
-- ---------------------------------------------------------------------
-- One checkout session per Razorpay order
create unique index if not exists checkout_sessions_rzp_order_uidx
  on public.checkout_sessions (razorpay_order_id)
  where razorpay_order_id is not null;

-- A Razorpay payment can only ever create one order
create unique index if not exists orders_rzp_payment_uidx
  on public.orders (razorpay_payment_id)
  where razorpay_payment_id is not null;

-- Makes "on conflict do nothing" in the ledger functions actually work
create unique index if not exists order_payments_order_kind_ref_uidx
  on public.order_payments (order_id, kind, reference)
  where reference is not null;

-- Admin filters (method / payment status) and the refund queue
create index if not exists orders_method_paystatus_idx
  on public.orders (payment_method, payment_status, created_at desc);

create index if not exists checkout_sessions_status_idx
  on public.checkout_sessions (status, updated_at desc);

create index if not exists checkout_sessions_user_idx
  on public.checkout_sessions (user_id, status);

-- ---------------------------------------------------------------------
-- 3. Admin payment actions: Razorpay orders are owned by the webhook
-- ---------------------------------------------------------------------

-- "Mark paid" is now for cash collected at the door (COD) only.
create or replace function public.admin_mark_paid(
  p_order_id uuid,
  p_mode text default 'cash',
  p_reference text default null,
  p_note text default null
)
returns table(ret_order_id uuid, ret_order_no bigint, ret_payment_status text, ret_amount numeric)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_order public.orders%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can update payments';
  end if;

  if p_mode is null or p_mode not in ('cash', 'upi', 'card', 'other') then
    raise exception 'Mode must be cash, upi, card or other';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;

  if v_order.payment_method = 'razorpay' then
    raise exception 'Online payments are recorded automatically and cannot be marked manually';
  end if;
  if v_order.status::text = 'cancelled' then
    raise exception 'A cancelled order cannot be marked paid';
  end if;
  if v_order.payment_status = 'paid' then
    raise exception 'Order is already marked paid';
  end if;
  if v_order.payment_status = 'refunded' then
    raise exception 'This payment was refunded';
  end if;

  insert into public.order_payments (order_id, kind, amount, mode, reference, note)
  values (v_order.id, 'payment', v_order.total, p_mode, p_reference, p_note);

  update public.orders set payment_status = 'paid' where id = v_order.id;

  return query select v_order.id, v_order.order_no, 'paid'::text, v_order.total::numeric;
end;
$function$;

create or replace function public.admin_mark_payment_failed(
  p_order_id uuid,
  p_note text default null
)
returns table(ret_order_id uuid, ret_order_no bigint, ret_payment_status text)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_order public.orders%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can update payments';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;

  if v_order.payment_method = 'razorpay' then
    raise exception 'Online payment status is managed automatically';
  end if;

  if v_order.payment_status <> 'pending' then
    raise exception 'Only a pending payment can be marked failed (current: %)', v_order.payment_status;
  end if;

  insert into public.order_payments (order_id, kind, amount, note)
  values (v_order.id, 'failed', v_order.total, p_note);

  update public.orders set payment_status = 'failed' where id = v_order.id;

  return query select v_order.id, v_order.order_no, 'failed'::text;
end;
$function$;

-- Ledger-only refund: valid for COD (cash handed back manually) only.
-- Razorpay refunds must go through the admin-refund edge function.
create or replace function public.admin_refund_payment(
  p_order_id uuid,
  p_note text default null,
  p_reference text default null
)
returns table(ret_order_id uuid, ret_order_no bigint, ret_payment_status text, ret_amount numeric)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_order public.orders%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can update payments';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;

  if v_order.payment_method = 'razorpay' then
    raise exception 'Online payments must be refunded through Razorpay (use the Refund button)';
  end if;

  if v_order.payment_status <> 'paid' then
    raise exception 'Only a paid order can be refunded (current: %)', v_order.payment_status;
  end if;

  insert into public.order_payments (order_id, kind, amount, reference, note)
  values (v_order.id, 'refund', v_order.total, p_reference, p_note);

  update public.orders set payment_status = 'refunded' where id = v_order.id;

  return query select v_order.id, v_order.order_no, 'refunded'::text, v_order.total::numeric;
end;
$function$;

commit;

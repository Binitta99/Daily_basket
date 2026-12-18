-- =====================================================================
-- 02_razorpay_checkout_support.sql
-- Run this SECOND (after 01). Safe to re-run.
--
-- Adds what the edge functions and the UI need:
--   * attach_razorpay_order      - edge fn: link the Razorpay order to a session
--   * record_session_failure     - webhook: remember why a payment attempt failed
--   * mark_session_refund_failed - webhook/admin-refund: auto-refund failed
--   * claim_admin_notification   - webhook: send ONE push per paid order
--   * my_pending_payments        - customer Orders page banner
--   * admin_refund_queue         - admin "needs refund" list
--   * admin_money_summary        - admin dashboard card (online vs COD)
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------
alter table public.checkout_sessions
  add column if not exists refund_error text,
  add column if not exists refund_attempts integer not null default 0,
  add column if not exists admin_notified_at timestamptz;

-- ---------------------------------------------------------------------
-- attach_razorpay_order  (service role only)
-- Called by the create-razorpay-order edge function after Razorpay
-- returns the order id. Ownership is checked against p_uid, which the
-- edge function takes from the verified JWT.
-- ---------------------------------------------------------------------
create or replace function public.attach_razorpay_order(
  p_uid uuid,
  p_session_id uuid,
  p_razorpay_order_id text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  update public.checkout_sessions
     set razorpay_order_id = p_razorpay_order_id,
         updated_at = now()
   where id = p_session_id
     and user_id = p_uid
     and status = 'pending'
     and razorpay_order_id is null;

  if not found then
    raise exception 'Checkout session not found or already started';
  end if;
end;
$function$;

-- ---------------------------------------------------------------------
-- record_session_failure  (service role only)
-- Razorpay "payment.failed": no order is created, the session stays
-- usable (the customer can retry inside the same Razorpay popup).
-- We only remember the reason so the Orders page can say "payment failed,
-- retry from your cart".
-- ---------------------------------------------------------------------
create or replace function public.record_session_failure(
  p_razorpay_order_id text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  update public.checkout_sessions
     set failure_reason = coalesce(nullif(btrim(p_reason), ''), 'Payment failed'),
         updated_at = now()
   where razorpay_order_id = p_razorpay_order_id
     and status in ('pending', 'expired')
     and order_id is null
     and razorpay_payment_id is null;
end;
$function$;

-- ---------------------------------------------------------------------
-- mark_session_refund_failed  (service role only)
-- Auto-refund (or admin refund) call to Razorpay failed: keep the session
-- in refund_needed and store the error so the admin queue shows it.
-- ---------------------------------------------------------------------
create or replace function public.mark_session_refund_failed(
  p_session_id uuid,
  p_error text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  update public.checkout_sessions
     set refund_error = left(coalesce(p_error, 'Refund failed'), 500),
         refund_attempts = refund_attempts + 1,
         updated_at = now()
   where id = p_session_id and status = 'refund_needed';
end;
$function$;

-- ---------------------------------------------------------------------
-- claim_admin_notification  (service role only)
-- The browser callback and the webhook can both finish the same payment.
-- Whoever calls this first gets TRUE and sends the push; the other gets FALSE.
-- ---------------------------------------------------------------------
create or replace function public.claim_admin_notification(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  update public.checkout_sessions
     set admin_notified_at = now()
   where id = p_session_id
     and status = 'completed'
     and admin_notified_at is null;

  return found;
end;
$function$;

-- ---------------------------------------------------------------------
-- my_pending_payments  (signed-in customer)
-- Rows for the Orders-page banner. Runs with the caller's rights, so RLS
-- applies as well as the explicit user_id filter.
--
-- ret_state:
--   'confirming'      - online payment started and not finished yet
--                       (show "Payment received, confirming your order"
--                        when the Razorpay popup was opened in the last 30 min)
--   'failed'          - payment attempt failed; tell them to retry from the cart
--   'refund_pending'  - paid but could not be fulfilled; refund is on its way
--   'refunded'        - refund issued
-- ---------------------------------------------------------------------
create or replace function public.my_pending_payments()
returns table(
  ret_session_id uuid,
  ret_state text,
  ret_amount_paise bigint,
  ret_razorpay_order_id text,
  ret_has_payment boolean,
  ret_reason text,
  ret_created_at timestamptz
)
language plpgsql
stable
set search_path to 'public'
as $function$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  return query
  select s.id,
         case
           when s.status = 'refund_needed' then 'refund_pending'
           when s.status = 'refunded'      then 'refunded'
           when s.failure_reason is not null and s.razorpay_payment_id is null then 'failed'
           else 'confirming'
         end,
         s.amount_paise,
         s.razorpay_order_id,
         (s.razorpay_payment_id is not null),
         s.failure_reason,
         s.created_at
    from public.checkout_sessions s
   where s.user_id = auth.uid()
     and s.order_id is null
     and s.razorpay_order_id is not null
     and (
          (s.status = 'pending'  and s.expires_at > now())
       or (s.status in ('refund_needed', 'refunded') and s.updated_at > now() - interval '7 days')
       or (s.status = 'expired' and s.failure_reason is not null
           and s.updated_at > now() - interval '1 day')
     )
   order by s.created_at desc;
end;
$function$;

-- ---------------------------------------------------------------------
-- admin_refund_queue  (admins)
-- Two kinds of rows:
--   'session' - customer paid, order could not be created (e.g. sold out)
--   'order'   - paid Razorpay order that was cancelled but not yet refunded
-- With auto-refund in the webhook, only failures stay here.
-- ---------------------------------------------------------------------
create or replace function public.admin_refund_queue()
returns table(
  rq_kind text,
  rq_session_id uuid,
  rq_order_id uuid,
  rq_order_no bigint,
  rq_customer_name text,
  rq_phone text,
  rq_amount numeric,
  rq_payment_id text,
  rq_reason text,
  rq_refund_error text,
  rq_attempts integer,
  rq_created_at timestamptz
)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can view this';
  end if;

  return query
  select 'session'::text,
         s.id,
         null::uuid,
         null::bigint,
         coalesce(a.full_name, pr.full_name, 'Customer'),
         a.phone,
         (s.amount_paise / 100.0)::numeric,
         s.razorpay_payment_id,
         s.failure_reason,
         s.refund_error,
         s.refund_attempts,
         s.updated_at
    from public.checkout_sessions s
    left join public.addresses a on a.id = s.address_id
    left join public.profiles pr on pr.id = s.user_id
   where s.status = 'refund_needed'

  union all

  select 'order'::text,
         null::uuid,
         o.id,
         o.order_no,
         o.customer_name,
         o.phone,
         o.total::numeric,
         o.razorpay_payment_id,
         'Order cancelled after online payment'::text,
         null::text,
         0,
         o.updated_at
    from public.orders o
   where o.payment_method = 'razorpay'
     and o.payment_status = 'paid'
     and o.status::text = 'cancelled'

  order by 12 desc;
end;
$function$;

-- ---------------------------------------------------------------------
-- admin_money_summary  (admins)
-- Dashboard card. Defaults to today (IST).
--   collected / refunded : money moved in the period (from the ledger)
--   to_collect           : COD orders due in the period, not yet paid
-- Always returns one row for 'cod' and one for 'razorpay'.
-- ---------------------------------------------------------------------
create or replace function public.admin_money_summary(
  p_from date default null,
  p_to date default null
)
returns table(
  ms_method text,
  ms_collected numeric,
  ms_refunded numeric,
  ms_payments bigint,
  ms_to_collect numeric
)
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_from date := coalesce(p_from, (now() at time zone 'Asia/Kolkata')::date);
  v_to   date := coalesce(p_to, coalesce(p_from, (now() at time zone 'Asia/Kolkata')::date));
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only admins can view this';
  end if;

  return query
  select m.method,
         coalesce(l.collected, 0)::numeric,
         coalesce(l.refunded, 0)::numeric,
         coalesce(l.payments, 0)::bigint,
         coalesce(t.to_collect, 0)::numeric
    from (values ('cod'::text), ('razorpay'::text)) as m(method)
    left join (
      select o.payment_method as method,
             sum(op.amount) filter (where op.kind = 'payment') as collected,
             sum(op.amount) filter (where op.kind = 'refund')  as refunded,
             count(*)       filter (where op.kind = 'payment') as payments
        from public.order_payments op
        join public.orders o on o.id = op.order_id
       where (op.created_at at time zone 'Asia/Kolkata')::date between v_from and v_to
       group by o.payment_method
    ) l on l.method = m.method
    left join (
      select o.payment_method as method, sum(o.total) as to_collect
        from public.orders o
       where o.delivery_date between v_from and v_to
         and o.payment_status = 'pending'
         and o.status::text <> 'cancelled'
       group by o.payment_method
    ) t on t.method = m.method
   order by m.method;
end;
$function$;

-- ---------------------------------------------------------------------
-- Permissions for the new functions
-- ---------------------------------------------------------------------
revoke execute on function public.attach_razorpay_order(uuid, uuid, text)  from public, anon, authenticated;
revoke execute on function public.record_session_failure(text, text)       from public, anon, authenticated;
revoke execute on function public.mark_session_refund_failed(uuid, text)   from public, anon, authenticated;
revoke execute on function public.claim_admin_notification(uuid)           from public, anon, authenticated;
grant  execute on function public.attach_razorpay_order(uuid, uuid, text)  to service_role;
grant  execute on function public.record_session_failure(text, text)       to service_role;
grant  execute on function public.mark_session_refund_failed(uuid, text)   to service_role;
grant  execute on function public.claim_admin_notification(uuid)           to service_role;

revoke execute on function public.my_pending_payments()                    from public, anon;
revoke execute on function public.admin_refund_queue()                     from public, anon;
revoke execute on function public.admin_money_summary(date, date)          from public, anon;
grant  execute on function public.my_pending_payments()                    to authenticated, service_role;
grant  execute on function public.admin_refund_queue()                     to authenticated, service_role;
grant  execute on function public.admin_money_summary(date, date)          to authenticated, service_role;

commit;

-- ---------------------------------------------------------------------
-- OPTIONAL: expire stale checkout sessions every 10 minutes.
-- Needs the pg_cron extension (Dashboard > Database > Extensions).
-- Uncomment and run separately if you want it.
-- ---------------------------------------------------------------------
-- select cron.schedule(
--   'expire-checkout-sessions',
--   '*/10 * * * *',
--   $$ select public.expire_checkout_sessions(); $$
-- );

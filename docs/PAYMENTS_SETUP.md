# Payments setup (Razorpay)

## 1. Apply the migrations
Run in order (SQL editor, or `supabase db push`):
1. `supabase/migrations/007_razorpay_security_and_integrity.sql`
2. `supabase/migrations/008_razorpay_checkout_support.sql`

## 2. Set secrets
```bash
supabase secrets set \
  RAZORPAY_KEY_ID=rzp_test_xxx \
  RAZORPAY_KEY_SECRET=xxx \
  RAZORPAY_WEBHOOK_SECRET=xxx \
  VAPID_PUBLIC_KEY=xxx \
  VAPID_PRIVATE_KEY=xxx \
  VAPID_SUBJECT=mailto:you@example.com
```
`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically.

## 3. Deploy
```bash
supabase functions deploy create-razorpay-order
supabase functions deploy razorpay-verify
supabase functions deploy cancel-paid-order
supabase functions deploy admin-refund
supabase functions deploy razorpay-webhook --no-verify-jwt
```

## 4. Razorpay dashboard
Settings → Webhooks → Add new webhook:
- URL: `https://<project-ref>.supabase.co/functions/v1/razorpay-webhook`
- Secret: choose one and copy it into `RAZORPAY_WEBHOOK_SECRET` (step 2). Redeploy not needed.
- Events: `payment.captured`, `payment.failed`, `order.paid`

## 5. VAPID keys (admin push)
```bash
npx web-push generate-vapid-keys
```
Use the public key for `VAPID_PUBLIC_KEY` and `VITE_VAPID_PUBLIC_KEY` (frontend `.env`), the private key for `VAPID_PRIVATE_KEY`.

## 6. Manual test checklist (use Razorpay test mode)
- [ ] Successful payment: order appears, status paid, one admin push.
- [ ] Failed payment (test failure card/UPI): no order, cart unchanged, Orders page says to retry.
- [ ] Tab closed right after paying: webhook creates the order; Orders page shows it.
- [ ] Sold out after paying: set stock to 0 between starting and paying; payment is auto-refunded, banner shows refund.
- [ ] Customer cancels a paid order: order cancelled, refund started in Razorpay dashboard.
- [ ] Admin refund: refund a failed auto-refund from the queue, and a paid order; COD order returns "Use the COD refund".
- [ ] Duplicate webhook: resend the event from the dashboard; still one order, one push, no second refund.

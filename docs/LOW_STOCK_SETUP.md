# Low-stock alerts setup

When an order brings a product from 11 to 10 (or lower), admins get an alert on web and phone.

1. **SQL** – run `supabase/migrations/012_low_stock_alerts.sql` in the Supabase SQL Editor.
2. **Secret + deploy**
   ```bash
   supabase secrets set LOW_STOCK_WEBHOOK_SECRET=pick-a-long-random-string
   supabase functions deploy low-stock-push --no-verify-jwt
   ```
3. **Database Webhook** (phone push when the app is closed): Supabase dashboard → Database → Webhooks → Create:
   - Table: `low_stock_alerts`, Event: **Insert**
   - Type: Supabase Edge Functions → `low-stock-push`
   - HTTP header: `x-webhook-secret` = the same string as in step 2
4. Admins switch on notifications once in the admin profile card (same as new-order alerts).

Test: set a product to 11 in Update stock, place an order for 1, and the alert appears (banner, chime, Products badge, push).
The limit is 10 in `012_low_stock_alerts.sql` and `LOW_STOCK_THRESHOLD` in `src/components/admin/shared.ts`.

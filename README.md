DailyBasket 

An installable, offline-capable PWA for ordering daily essentials (milk, bread, eggs, groceries) from a neighbourhood store.

Final project report · PWA One-Week Build Challenge · Team A · 

 Live URL (HTTPS) :(https://daily-basket-alpha.vercel.app/)
 Git repository  :https://github.com/Binitta99/Daily_basket.git
 Team Members  :1.Binitta Ann Biju
                2.Don Davis
                3.Elna S Bijo

1. Overview

DailyBasket lets a customer order milk, bread and groceries in under a minute, choose a delivery slot, and pay by Cash on Delivery or Razorpay (test mode). A store admin manages products, stock and orders from the same app.

The brief's focus for Team A was the full e-commerce flow with an offline cart. The app is built so that browsing, cart changes and order placement all keep working with no network, and sync automatically once the connection returns.

Objectives 

- Complete e-commerce flow: browse → cart → checkout → order tracking → reorder
- Cart persisted in IndexedDB, surviving offline use and app restarts
- Orders placed offline are queued and delivered on reconnect
- Admin tools for products, stock and order status
- Installable, offline-capable PWA deployed on HTTPS



2. Tech stack


 Frontend : React 19, Vite, TypeScript, Tailwind CSS v4, React Router 7 
 PWA tooling : vite-plugin-pwa (Workbox, generateSW) 
 Offline data : IndexedDB via Dexie.js 
 Backend & auth : Supabase (Postgres, Auth, Storage, Realtime, Edge Functions) 
 Payments : Razorpay (test mode) + Cash on Delivery 
 Push : Web Push with VAPID keys (sent from a Supabase Edge Function) 
 Hosting : Vercel (SPA rewrite in vercel.json) 

 3. Features

Customer Features


Home with categories (Dairy, Bakery, Fruits & Vegetables, Staples), hero banner and search :   src/pages/HomePage.tsx
Product list with category and price filters, sorting (name / price) :   src/pages/ProductsPage.tsx
Product cards with price, unit and (In stock / Out of stock) status : src/components/ProductCard.tsx
Cart with quantity stepper, stored in IndexedDB : src/lib/cart.ts
Checkout: saved addresses, delivery slot (Morning 6–9 / Evening 5–8), COD or Razorpay : src/pages/CheckoutPage.tsx 
Order history, order status, cancel (with automatic refund for paid orders) :src/pages/OrdersPage.tsx 
One-tap Reorder on any past order :reorder_to_cart RPC via src/lib/Orders.ts
Pending-order list for orders saved offline (retry / discard)  :  src/components/PendingOrders.tsx


Admin Features


Login with role-based access (admin role) : src/auth/
Product CRUD with image upload (Supabase Storage) :src/pages/AdminProductsPage.tsx
Stock updates with history :src/components/StockPanel.tsx
Order list with status updates and payment status :src/pages/AdminOrdersPage.tsx
Refund queue and money summary :src/pages/AdminRefundsPage.tsx
Web-push alert to admins on every new paid order :supabase/functions/_shared/push.ts, public/push-sw.js



4. Architecture


┌──────────────────────────── Browser (installed PWA) ─────────────────────────────┐
│                                                                                  │
│  React UI  ──►  lib/cart.ts, Orders.ts, useCatalog.ts                            │
│                     │                                                            │
│                     ▼                                                            │
│              Dexie / IndexedDB  ("dailybasket")                                  │
│     cart · cartOps · queuedOrders · products · categories · addresses            │
│                     │   (sync on reconnect / app open)                           │
│                     ▼                                                            │
│  Service worker (Workbox): precache app shell + CacheFirst product images        │
│                     + push-sw.js (push + notificationclick)                      │
└─────────────────────┬────────────────────────────────────────────────────────────┘
                      │ HTTPS
┌─────────────────────▼──────────────────── Supabase ──────────────────────────────┐
│  Auth · Postgres (RLS) · Storage (product images) · Realtime                     │
│  Edge Functions: create-razorpay-order, razorpay-verify, razorpay-webhook,       │
│                  cancel-paid-order, admin-refund  ──►  Web Push to admins        │
└──────────────────────────────────────────────────────────────────────────────────┘


Design principle: Screens read from IndexedDB, never directly from the network, so the app behaves the same online and offline. The network only syncs that local state.

Project structure


src/
  auth/         AuthProvider, route guards (RequireAuth, GuestOnly), validation
  components/   UI (ProductCard, OfflineBanner, PendingOrders, StockPanel, …)
  lib/          cart.ts, offlineQueue.ts, db.ts (Dexie), push.ts, Orders.ts, Payments.ts
  pages/        Customer pages + Admin pages
  types/        Shared TypeScript types
public/         PWA icons, push-sw.js, _redirects
supabase/
  schema.sql, seed.sql, migrations/   Database
  functions/                          Edge Functions (payments, refunds, push)
docs/PAYMENTS_SETUP.md                Razorpay + VAPID setup guide


Data model (Postgres)

categories, products (price, unit, stock, image, active flag), orders (address, delivery slot, payment method, status, total), order_items (name/price snapshot per line), cart_items (server copy of the cart), push_subscriptions, profiles (role), plus payment/refund tables from migrations 007–008. Row Level Security restricts customers to their own rows; admin actions are guarded by role.


5. Caching strategy

This section answers the brief's requirement that the README explains the caching choices.

| Resource                                         | Strategy                                            | Reason                                |

App shell (JS, CSS, HTML, SVG, PNG, ICO, Latin variable font) | Precache (Workbox globPatterns)          | The app must open instantly with no network. 
Product images (from Supabase Storage)             | Cache-first, product-images cache, max 100 entries, 30 days | Images rarely change; avoids re-downloading on slow networks. |
Product & category                                | Stale-while-revalidate, implemented in app code (useCatalog.ts): render the IndexedDB copy first, then fetch from Supabase and refresh the copy  |   Data is fetched through the Supabase client rather than plain fetch URLs, so it is cached in IndexedDB instead of the Workbox runtime cache. This also lets the cart use the same data offline. |
| Cart | Local-first in IndexedDB with an operation log (cartOps) | Changes work offline; the log is replayed to Supabase in order when online. |
| Orders placed offline | Outbox (`queuedOrders) | Guarantees an order made without signal is not lost. |
| Razorpay and API calls | Never cached | Payments must always hit the network. |

Navigation fallback: vercel.json and public/_redirects rewrite all paths to index.html, so deep links work for a client-side router.



6. Offline & sync design

Cart : Every change writes to the cart table and appends a record to cartOps inside one IndexedDB transaction. flushCartOps() then upserts/deletes on Supabase, oldest first. If the network is down it stops and retries later; if the server rejects an operation for a real reason it is dropped so it cannot block the queue. A change counter prevents a slow server read from overwriting a newer local change.

Orders: If checkout fails with a network error, the order payload is saved to queuedOrders (tagged with the user's id) and the user is told it is saved. syncQueuedOrders() runs when the app opens and whenever the browser fires online. It sends orders oldest-first, removes the purchased items from the cart, and, for orders that fail for a real reason, keeps them with an error so the customer can Retry or Discard. A queued order is never sent from a different account.

Catalog & addresses: Products, categories and saved addresses are mirrored in IndexedDB so browsing and checkout address selection work offline after one online visit.

Offline UX: OfflineBanner appears whenever the browser is offline. Razorpay is disabled offline and the payment method falls back to Cash on Delivery. Actions that need the server (reorder, cancel) show a clear "needs an internet connection" message.

Account safety: The customer area remounts when the signed-in user changes, and clearUserData removes cached per-user data on sign-out, so one user's cart/orders never show for another.



7. Payments (Razorpay test mode)

- create-razorpay-order creates the Razorpay order server-side from DB prices (the client never sets the amount).
- razorpay-verify verifies the payment signature; razorpay-webhook (payment.captured, payment.failed, order.paid) is the safety net if the tab is closed after paying.
- Duplicate webhooks are idempotent: one order, one push, no second refund.
- If an item sells out between starting and completing payment, the payment is **auto-refunded**.
- Customers can cancel a paid order (refund starts automatically); admins can refund from a queue.


 8. PWA checklist

| Requirement                                             |          Evidence 

| Web app manifest: name, short_name, icons 192 + 512 + maskable, theme_color, start_url, display standalone | vite.config.ts → VitePWA({ manifest })
| Service worker registered, app-shell precaching | Workbox generateSW, registerType: 'autoUpdate'
| Installable (Android Chrome, desktop Chrome) |  Manifest + SW + HTTPS; 
| App opens offline with cached catalog and an offline banner |  useCatalog.ts, OfflineBanner.tsx 
| Cache-first for images/static assets |  Workbox runtime rule product-images + precache 
| Network-first / stale-while-revalidate for product data | Implemented in useCatalog.ts (IndexedDB)
| Offline actions queued in IndexedDB and synced on reconnect | cartOps, queuedOrders; sync on online event and app open 
| Push or in-app notification for one real event |Web Push to **admins** on new paid orders. Customer-facing order-status updates are in the      cancel-fix patch (see §10). 
| Responsive 360 px → desktop, touch targets ≥ 44 px |Tailwind responsive grid; controls use h-11 / min-h-11 (44 px) 
| HTTPS deployment + README (setup, architecture, caching) |  This document |

Background Sync API is not used. The brief allows "retry on reconnect otherwise", which is what this app does (online event + on app open), and which also works on iOS and Firefox.


9. Testing & results

Offline / airplane-mode test 

1. Open the deployed URL on a phone, log in, install to the home screen.
2. Browse products once online (this fills the IndexedDB catalog).
3. Turn on airplane mode and reopen the installed app.  App shell loads, products show, offline banner visible.
4. Add items to the cart, change quantities, close and reopen the app.  Cart persists.
5. Check out with Cash on Delivery.  "Order saved, will be sent when you're back online"; it appears in the pending list.
6. Turn airplane mode off.  Order syncs automatically and appears in order history.
7. As admin, update the order status / receive the new-order push.


10. Challenges, limitations & future work

Challenges solved

- Keeping local and server carts consistent: solved with an ordered operation log and a change counter so stale server reads never overwrite newer local edits.
- Money correctness: amounts computed server-side, signature verification, idempotent webhooks, automatic refund on sell-out.
- Multi-account devices: per-user queue ownership and cache clearing on sign-out.

Limitations

- No new version available silent auto-update.
- No iOS install instructions in the UI.
- Push notifications go to admins only; customers do not yet receive a push.


Next steps

1. Add a useRegisterSW-based "New version available, tap to refresh" toast (`registerType: 'prompt').
2. Add an iOS Safari install hint (Share → Add to Home Screen) shown on iOS when not in standalone mode.
3. Merge cancel-fix/ and send a customer push when status changes.
4. Stretch goals from the brief: daily subscription (e.g. 1 L milk every day), coupon codes, low-stock alerts.



11. Getting started

Prerequisites

Node.js 20+, a Supabase project, (optional) a Razorpay test account.

Setup

bash

cd Daily_basket
npm install
cp .env.example .env     


.env (frontend, public values only):

VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
Public VAPID key for admin web-push (same value as the VAPID_PUBLIC_KEY secret)
VITE_VAPID_PUBLIC_KEY=BN56VOpMW4FYWnS_b7O-QmOiDbeHEUbEhQNw_VkufvHb1d6803EXBmVw6Re1rsIvqEW-TcRJ4JJOz11lOWvpcq8


supabase secrets

Secrets such as RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET and VAPID_PRIVATE_KEY belong only in Supabase secrets (supabase secrets set), never in the frontend .env or in Git.

 Database

1. Run supabase/schema.sql, then the files in supabase/migrations/ in numeric order (and cancel-fix/supabase/migrations/009_realtime_orders.sql if you merge the patch).
2. Run supabase/seed.sql for starter categories and products.
3. Create a user through the app's signup page, then set that profile's role to admin to access /admin.

Edge Functions & Razorpay

Set secrets, deploy the five functions and register the webhook.

Run

bash
npm run dev       # development (service worker/push need a production build)
npm run build     # type-check + production build
npm run preview   # serve the build locally to test install & offline


To test PWA behaviour, use npm run build && npm run preview (or the deployed HTTPS URL). The service worker is not active in dev mode.

12. Credits

- Built by Binitta ,Don ,Elna for the J&J PWA one-week build challenge, December 2026.
- Libraries: React, Vite, Tailwind CSS, Dexie, Supabase, Workbox / vite-plugin-pwa, Razorpay.


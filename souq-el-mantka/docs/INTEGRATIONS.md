# External integrations – what is connected and what is not

Nothing in this project pretends to be connected. This is the exact state.

| Integration | State | What's needed to enable |
|---|---|---|
| **Supabase** (DB, Auth, Storage, Realtime, pg_cron) | ✅ Required and used | Project URL + anon key (SETUP.md) |
| **OpenStreetMap** tiles (Leaflet) | ✅ Works, no key | For heavy traffic switch to a commercial tile provider (MapTiler, Stadia…) per the OSM tile usage policy — change `TILE` in `src/components/MapPicker.tsx` |
| **Phone dialer** (`tel:` links), **WhatsApp** (`wa.me` links) | ✅ Works | — |
| **SMS OTP** | ⚙️ Code path implemented (`VITE_AUTH_MODE=otp`) | Configure an SMS provider in Supabase Auth → Phone (Twilio / Vonage / MessageBird / Textlocal). Credentials stay in Supabase, never in the app |
| **Firebase Cloud Messaging** (push while app closed) | ❌ Not implemented | See plan below |
| **Telephony** (in-app calling, call status) | ❌ Not implemented | See plan below |
| **Payment gateway** (Paymob, Fawry, …) | ❌ Not implemented | See plan below |
| **SMS notifications** to merchants/customers | ❌ Not implemented | Same pattern as FCM, using an SMS API |

## Firebase Cloud Messaging – integration plan
1. Create a Firebase project, add a Web app, generate a VAPID key and a service-account JSON.
2. Frontend: add the Firebase SDK + a `firebase-messaging-sw.js` service worker; after permission,
   save the token to `public.push_tokens` (table + RLS already exist).
3. Server: a Supabase Edge Function `send-push` that reads `push_tokens` for `notifications.user_id`
   and calls the FCM HTTP v1 API with the service-account credentials stored as **Edge Function
   secrets**.
4. Trigger it with a Database Webhook on `INSERT` into `public.notifications` where
   `priority in ('high','critical')`.
5. Flip `app_settings.notifications.push_enabled` to `true`.

## Telephony – integration plan
1. Choose a provider with Egyptian numbers (e.g. Twilio, Vonage, or a local VoIP provider).
2. Edge Function `start-call` (provider secrets as Edge secrets) creating a call between the employee
   and the merchant; store the provider call id in `call_attempts.provider_call_id`.
3. Provider status webhook → Edge Function updating `call_attempts.provider_status`.
4. Keep the manual outcome recording: the provider status says whether a call connected, not whether
   the merchant agreed to anything.

## Payments – integration plan
1. Merchant account with Paymob (cards, wallets, Fawry reference) or Fawry directly.
2. Edge Function `create-payment` creates an intention/order with the gateway using secret keys and
   returns the checkout URL; insert `payments` with `method='gateway', status='pending'`.
3. Gateway callback (HMAC-verified) Edge Function sets `status='paid'` and activates the
   subscription / settles commissions.
4. Flip `app_settings.payments.online_gateway_configured` to `true` only after end-to-end tests in the
   gateway's sandbox.

Until then: orders are **cash on delivery**, and subscriptions, commissions, featured placements and
ads are collected manually and recorded by the admin. The platform never charges anyone
automatically.

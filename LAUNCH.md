# Launch checklist — Jos Express pilot

Times are Lagos time. Online booking for a departure closes at **8:00pm the night before**.
The first departure customers can book from launch day (10 Dec) is **Fri 11 Dec, 9:00am**.

## Once, before launch (with Claude) — done 9 Dec

Live at https://jos-express.vercel.app. Departures exist from 11 Dec to 9 Jan; add more on the
pilot desk before 9 Jan. Supabase email confirmation is **off** (its built-in mailer sends only
2 emails an hour), so customers are signed in as soon as they sign up.

- [x] Code pushed to the private GitHub repo `jos-express`.
- [x] Vercel project created from that repo; environment variables set (see `.env.example`):
      `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
      `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `PUBLIC_APP_URL` (the Vercel address).
- [x] Deployed; site opens on a phone.
- [x] Supabase → Authentication → URL Configuration: Site URL and Redirect URLs set to the
      Vercel address (otherwise sign-up and password-reset emails link to the wrong site).
- [x] Operator signs up on the site; Claude gives that account the super admin role.
- [x] Departures created on the pilot desk for 11 Dec onward (one Jos → Abuja, 9:00am, daily).
- [x] Real test booking JX-7Y9S6Y (9 Jan): held, bank details shown, cancelled by the
      customer, seat freed. Confirm-payment on the desk is covered by the automated tests.

## Every evening

- **Before 8:00pm:** on the pilot desk (`/admin/pilot`), open tomorrow. Confirm every bank
  transfer that has landed: tap **Confirm payment** on that booking.
- Unpaid holds release themselves after 60 minutes (checked every 5 minutes), and all of
  them at the 8pm cut-off.
- **8:00pm:** tap **Copy driver list** or **Send list on WhatsApp** and send it to the driver.
- Unsold seats are released at 8pm. If the guarantee is on and a seat is empty, it can be
  sold in the morning as a walk-in at the empty-seat offer price (₦17,000).

## Every morning

- Walk-ins: **Staff → Walk-in booking**. Pick the seat, tick *Empty-seat offer* if selling at
  ₦17,000, take cash, tap **Confirm cash payment**. A seat that is already sold is refused.
- At boarding: **Boarded** for each passenger who shows; **No-show** for anyone who doesn't
  (fare kept).
- Pay the driver by transfer at departure, then tap **Mark departed**.
- If the reserve paid for an empty seat, enter the amount under *Reserve spent on empty seats*.

## Refunds

- A customer who cancels before the cut-off after paying shows **Refund due** on the desk.
  Send the transfer back, then tap **Mark refunded**.

## Turning things on later (no code change, just Vercel env vars + redeploy)

- Card payments: `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, then the webhook URL in Paystack
  (see `DEPLOY.md`).
- SMS: `TERMII_API_KEY`, `TERMII_SENDER_ID`.
- Email alerts to you: `RESEND_API_KEY`, `ADMIN_ALERT_EMAIL`. With a sender connected in
  Supabase (Auth → SMTP), email confirmation can be switched back on.
- Offline mode / install prompt: the service worker (`/sw.js`) is not produced by the Vercel
  build yet, so the app runs as a normal website. Fix after the pilot is stable.

## If something breaks

- Vercel → Deployments → last good one → **Instant Rollback**.
- Database changes are additive; rolling back the site never needs a database rollback.

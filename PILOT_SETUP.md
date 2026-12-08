# Jos Express — 30-day pilot setup

## What changed

**Passengers (no account needed)**
- Home shows Jos ⇄ Abuja only, the ₦21,500 price, and the booking rules.
- Search shows each departure's time, seats left, drop-off point, whether it is a
  guaranteed departure or "departs when full", and closes at 8pm the night before.
- Seat map for a 5-seater: seat 1 beside the driver, seats 2–4 in the back.
- Checkout takes a name and phone number. The seat is held for 60 minutes while
  the customer pays by bank transfer; unpaid holds are released automatically.
  Seats are locked in the database, so two people can never book the same seat.
- Ticket page (`/booking/JX-XXXXXX`) works from any phone: bank details with copy
  buttons, a WhatsApp button for the receipt, a countdown, the policy, and
  phone-verified cancellation before the 8pm cut-off.
- Tickets tab lists bookings made on that phone and finds any ticket by reference.
- Flyer tracking: add `?src=` to any link or QR code, e.g.
  `https://josexpress.online/?src=flyer-park`. The pilot desk shows seats per source.

**Admin**
- `/admin/departures`: one-click setup of the Jos ⇄ Abuja routes and the park, then
  create 30 days of departures in one go.
- `/admin/pilot` (Pilot desk): per day, confirm transfers, chase unpaid holds and send
  reminders on WhatsApp, copy or send the 8pm driver list, mark boarded/no-show,
  cancel and track refunds, record reserve spent on empty seats, and pause the
  guarantee for all future departures (stop rule). Pilot totals at the top.

**Fixes**
- Search failed because nothing in the app created trips; the scheduler fixes that.
- Super-admin pages called a database function that no longer exists over the API
  and always returned "Forbidden". They now check roles directly.
- Seat availability for visitors who are not signed in was always shown as empty.

## Before launch

1. Fill in the bank account in `src/lib/pilot.config.ts` (`bank`). The pilot desk shows a
   warning until you do. Check `whatsappNumber` too.
2. Apply the two new database migrations, in order:
   - `supabase/migrations/20261208120000_pilot_no_show_status.sql`
   - `supabase/migrations/20261208120100_pilot_booking_flow.sql`
3. Deploy the code (push to the GitHub repo connected to Lovable, or paste the changed
   files into Lovable).
4. Sign in as super admin → **Departures** → "Create routes and park" → create 30 days
   of 9:00 Jos → Abuja departures with the Abuja drop-off point.
5. Book one test seat yourself from your phone, confirm it on the Pilot desk, then cancel it.

## Daily routine

- Through the day: Pilot desk → confirm transfers as receipts arrive on WhatsApp.
- 8pm: unpaid holds for tomorrow are released automatically. Open tomorrow → "Send list on WhatsApp" to the driver.
- Evening: "Reminder" button for each paid passenger.
- Morning: mark Boarded / No-show, then Mark departed. Enter any reserve spent on empty seats.

## Not in this build

- Card payment (Paystack): needs a Paystack account and secret key.
- Automatic SMS/WhatsApp messages: reminders are one-tap WhatsApp links for now.
- Waybill, alerts and profile tabs are hidden from passengers during the pilot (pages still exist).

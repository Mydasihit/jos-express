# Jos Express V1: from pilot to production

Written 14 Dec 2026. Decisions from the owner:

- **Vehicles:** flexible. Each vehicle has a type and a seat count, set when it is added.
- **Routes:** any city pair the admin adds.
- **Operators:** our team only (super admin plus staff accounts). Drivers only see their own trips.
- **Refunds:** automatic through Paystack for online payments. Bank transfers stay manual.

The live site has 30 upcoming departures and 6 bookings. Every phase keeps them working.
Each phase ships on its own: a new migration (re-runnable, never an edit to an applied one),
code, tests, then your approval to apply the migration and to push.

## What is pilot-only today

| Area | Today | V1 |
| --- | --- | --- |
| Business rules | Fare ₦21,500, 4 seats, 60-min hold, 30-min departure window, bank details, WhatsApp, Jabi drop-off are constants in `pilot.config.ts`; changing one needs a deploy | Stored in the database, edited on an admin **Settings** page |
| Trips | Only "guaranteed", drop-off and status can change after scheduling. Cancelling a trip doesn't touch its bookings | Full edit, move passengers, cancel with notices and refunds |
| Vehicles | Every trip is a 5-seater with one seat map. The vehicles table is unused (0 rows) | Vehicle register; the seat map is drawn from each vehicle's seat count |
| Drivers | The drivers table is unused (0 rows); no admin form | Driver register, assigned per trip |
| Routes | Homepage search is locked to Jos and Abuja; cities come from a fixed list of 7 | Any city; search and SEO pages follow active routes |
| Scheduling | "Set up the pilot" one-off scheduler | Weekly timetable that creates departures ahead automatically |
| Refunds | List of refunds due; admin sends money by hand and taps Mark refunded | Paystack refund API, with status tracked from Paystack's events |
| Wording | "Pilot desk", "pilot numbers", guarantee reserve | "Operations", plain business terms |

## Phase 1: Settings and routes

- Move business rules into the database and add an admin **Settings** page: hold minutes, booking
  cut-off (time the night before), free-cancellation cut-off, departure window, default booking fee,
  bank details, WhatsApp and phone, and the support email.
- Customer pages, emails, the Terms page and the FAQs read these settings, so they stay in step.
- Routes: free-text cities, edit and deactivate, an optional return route, and per-route defaults
  (fare, booking fee, journey time, drop-off points).
- Search lists every city with an active route. Rename the Pilot desk to **Operations**.

## Phase 2: Vehicles and drivers

- **Vehicles page:** plate, type (car, Sienna, bus or custom), seat count, an optional
  seats-per-row layout, status (active or off road), and home park.
- **The seat map is drawn from the vehicle:** driver row first, then rows of the set width.
  Current 5-seater trips keep their layout.
- **Drivers page:** name, phone, licence number, default vehicle, and an optional login so the
  driver sees their manifest.

## Phase 3: Trip management (the core of V1)

- **Timetable:** for each route, set days of the week, departure time, park, vehicle (or seat
  count), fare and "guaranteed". A daily job creates departures up to N days ahead (N set in
  Settings). Editing the timetable changes future departures that have no bookings.
- **Trips page:** filter by date, route, status and fill. For each trip you can:
  - **edit** the time, fare (new bookings only), vehicle and seats (never fewer than seats sold),
    driver, park, drop-off, cut-off and "guaranteed";
  - **change the time:** booked passengers get an email (SMS too once SMS is switched on);
  - **move passengers:** move a booking to another trip, keeping or choosing seats, and email them;
  - **add a one-off trip** outside the timetable;
  - **cancel the trip:** every booking is cancelled, passengers are told and offered a move to
    another trip, and refunds start automatically;
  - **close or reopen sales**, mark it departed or completed, and print or send the manifest.
- **Seat-level desk:** block and unblock seats, and change a passenger's name or phone.

## Phase 4: Automatic refunds

- On a free cancellation, a trip cancelled by us, or a manual refund, Paystack's refund API
  returns the full amount to the card or account used.
- Refund status (pending, processed, failed) is tracked from Paystack's refund events on the
  existing webhook. The customer gets an email when the refund is sent. Failures go to the admin
  with a retry button.
- Bank-transfer bookings stay manual: the system lists them, you pay, then tap Mark refunded.
- Tests use mocked Paystack responses. With only live keys set, the first real refund has to be
  a small real booking you make and cancel yourself.

## Phase 5: Reporting and staff tools

- **CSV export** of bookings, manifests and payments, by date range and route.
- **Revenue by route, trip and day:** seats sold, fill rate, refunds, Paystack fees.
- **Driver payouts:** amount due per trip; mark it paid with a date and reference.
- **Staff accounts:** an operations role and a boarding role. Walk-in sales and check-in go
  through the same seat locks as online bookings.

## Open decisions (defaults used unless you say otherwise)

1. Fare changes apply to new bookings only. Existing passengers keep their price.
2. On a trip we cancel, passengers can move to another trip or get a full refund. We absorb the
   Paystack fee.
3. Timetable look-ahead: 14 days.
4. The booking cut-off and free cancellation stay at 8pm the night before, both editable.
5. SMS (Termii), push notifications and analytics stay off until you turn them on. The Privacy
   Policy is updated first.

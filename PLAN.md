# Production-readiness plan (pilot build → 30-day paid pilot)

Written 8 Dec 2026, before any code changes. Branch: `pilot-production`.

## Where the code came from

The folder held two zip exports, not a git checkout. `jos-express-pilot.zip` is the
full codebase plus the pilot changes (8 new files, 12 changed). This repo has two
import commits: the pre-pilot export, then the pilot build. It has **no remote and
no shared history with the Lovable GitHub repo**, so it cannot be pushed there as is.

## Baseline (measured)

| Check | Result |
| --- | --- |
| `bun install` | OK (771 packages) |
| `bunx tsc --noEmit` | 0 errors |
| `bun run build` | OK |
| `bun run lint` | 1,228 errors: 1,134 Prettier formatting, 91 `any`, 3 empty blocks |
| Service-role key in client JS | None found |
| Home entry chunk | 192 KB gzipped (target < 250 KB; admin already split by route) |
| Local Supabase | **Blocked: no Docker and no Supabase CLI on this machine** |

## What is missing or broken against the spec

Seat safety and money
1. **Walk-in sales skip seat locking.** `createWalkinBookingFn` only checks the seat
   count, never which seat. Two staff, or staff and an online buyer, can sell seat 2
   twice. Route it through a locked RPC (Phase 1/5).
2. **Late-payment confirm has a race.** The desk's "confirm payment" on an expired
   hold checks free seats without locking the trip, so a new booking can slip in
   between. Move it into SQL with a row lock (Phase 1, reused by the Paystack webhook).
3. **"Mark boarded" accepts any status**, including cancelled. That silently re-takes
   the seats and can overbook the car. Allow it only from paid / checked in.
4. **Admin cancel of a no-show flags a refund**, which contradicts the forfeit rule.
5. **Phone check is loose.** `234` plus any 9+ digits passes, so 14-digit numbers are
   accepted. Require exactly `234` + 10 digits starting 7, 8 or 9.
6. **Offline taps can book later.** The service worker queues server-function POSTs
   with Background Sync, so a "Hold my seat" tap made offline can replay hours later
   and create a booking the customer no longer expects. Booking and payment must
   never be queued; show a clear offline state instead (Phase 1 fix, Phase 4 test).

Data exposure
7. Anonymous users can read every trip column over the REST API, including
   `guarantee_cost`, `driver_user_id` and `vehicle_id`. Restrict with column grants.
8. No rate limits on holds or on the last-4-digits cancel check (10,000 combinations).
9. `claimSuperAdminFn` is check-then-insert (two first sign-ups can both win) and is
   live in production.

Operations
10. Bank details are placeholders. Fill with UBA / YARIES DIGITAL LABS / 1031839199.
11. Expired holds are released only when someone loads a page. Add a scheduled
    release using the existing cron-hook pattern so the 8pm list is always clean.
12. Departure reminders only reach signed-in users with email. Every pilot customer
    is a guest, so nobody gets a reminder today (Phase 3).
13. No driver payout records, no reserve warning, no CSV export (Phase 5).
14. Search's default date is computed once at module load, so a long-running server
    or open tab shows yesterday as "today" after midnight.

PWA
15. The logo is a 610 KB PNG served from Lovable's `/__l5e/` asset path. It only
    exists on Lovable hosting and is heavy on Slow 3G. Ship an optimised copy in
    `public/` (Phase 4).
16. No update prompt (`autoUpdate` with `skipWaiting: false`).

Housekeeping
17. Lint fails. Auto-fix formatting in one commit, then fix the rest by hand.

## Order of work

1. **Phase 0**: lint clean, `.env.example` stub, local Supabase + migrations from
   scratch, `scripts/seed-local.ts` (idempotent), bank details.
2. **Phase 1**: Playwright suite. Fix 1–6, 14 as the tests expose them, in a new
   migration (`…_pilot_hardening.sql`), never by editing applied ones.
3. **Phase 2**: Paystack behind `PAYSTACK_SECRET_KEY`; webhook reuses the locked
   late-payment RPC from Phase 1.
4. **Phase 3**: SMS interface + Termii adapter, sent-marker table for idempotency.
5. **Phase 4**: offline ticket, update prompt, logo, Lighthouse.
6. **Phase 5**: return trips, payouts, reserve warnings, CSV, walk-in via RPC.
7. **Phase 6**: RLS column grants, rate limits, bootstrap lock, `SECURITY.md`.
8. **Phase 7**: `.env.example`, `DEPLOY.md`, then deploy and smoke test **only after
   you say go**.

## Decisions needed

- **Local database.** Phases 0, 1, 5 and 6 need a local Supabase, which needs Docker.
- **Repo.** To land this in Lovable, I need the GitHub repo connected to Lovable.
  I'll clone it, create a branch, and replay these commits on top.
- Still open but stubbed behind config (see `OPEN_QUESTIONS.md`): Paystack keys,
  SMS provider and sender ID, Abuja → Jos return trip, pilot start date.

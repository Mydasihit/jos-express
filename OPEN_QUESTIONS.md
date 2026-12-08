# Open questions

Each item is stubbed behind config so work can continue. Update this file when answered.

| # | Question | Current stub | Where |
| --- | --- | --- | --- |
| 1 | Local database: install Docker Desktop + Supabase CLI here, or another option? | Blocks Phase 0 DB checks and Phases 1, 5, 6 tests | — |
| 2 | GitHub repo connected to Lovable (URL + access) | Work lives on local branch `pilot-production` with no remote | — |
| 3 | Paystack test and live keys | Paystack off when `PAYSTACK_SECRET_KEY` is unset; bank transfer only | env |
| 4 | SMS provider and sender ID (Termii?) | SMS adapter logs instead of sending when key unset | env |
| 5 | Abuja → Jos return trip: yes at what time, or no | Scheduler supports it; no return departures seeded | `pilot.config.ts` |
| 6 | Pilot start date | Seed uses today + 3 days locally | `pilot.config.ts` |

## Answered

- Bank account: UBA / YARIES DIGITAL LABS / 1031839199
- WhatsApp support: 0806 410 3799
- Abuja drop-off point: Jabi

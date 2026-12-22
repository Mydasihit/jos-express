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

## SEO spec (JOS_EXPRESS_SEO_POLICY.md), added 2026-12-09

All editable in Admin → Site content / Market fares once the SEO migration is applied. Pages hide or fall back when a value is missing.

| # | Question | Current stub | Where |
| --- | --- | --- | --- |
| 7 | Ngo Talatu Jang Park: exact street address, map pin (lat/lng), opening hours, 3–6 real photos, directions | Address "Jos, Plateau State"; generic directions; no map or photos | Site content → Park pages |
| 8 | Social profile links (Instagram, Facebook, X, TikTok) for Organization `sameAs` | Empty; omitted from structured data | Site content → Business details |
| 9 | Google Business Profile review link (`g.page/r/…/review`) | Empty; "Ask for review" button hidden on the pilot desk | Site content → Business details |
| 10 | Exact Jabi drop-off spot (landmark) and onward-travel notes | "Jabi, Abuja. Your driver confirms the exact stop" | Site content → Drop-off points |
| 11 | Competitor fares: date each was checked and source (link, call, park visit) | All six rows dated 2026-12-09 from the brief, no sources. Warning shows after 45 days | Market fares |
| 12 | Add a flight row (Jos–Abuja air fare) to the fare table? | Not included | Market fares |
| 13 | FAQ wording from real WhatsApp questions | 8 route + 6 general FAQs written from the booking rules | Site content → FAQs |
| 14 | Analytics IDs: GA4 measurement ID (`VITE_GA4_ID`) and Microsoft Clarity project ID (`VITE_CLARITY_ID`) | Off until set; events are no-ops. Public pages only | Vercel env (Production + Preview), then redeploy |
| 15 | `www.josexpress.online` DNS: add it to Vercel so the 301 to the bare domain works | Code redirects www once the domain reaches Vercel | Vercel → Domains |
| 16 | Business email and registered address for the contact/about pages | Hidden when empty | Site content → Business details |

## Privacy Policy and Terms of Service, added 2026-12-14

Pages: `/privacy` and `/terms` (src/routes/privacy.tsx, terms.tsx). Contact email and effective date live in `LEGAL` in src/lib/seo/content.ts.

| # | Question | Current default | Where to change |
|---|---|---|---|
| 17 | Have a Nigerian lawyer review both pages before relying on them | Written against the NDPA 2023 and FCCPA 2018 from how the app works | Both pages |
| 18 | Registered address and RC number of Yaries Digital Labs Ltd | Pages say "a company registered in Nigeria"; the address appears once set | Site content → Business details |
| 19 | Retention periods stated (6 yrs bookings/payments, 2 yrs messages and install data) are not enforced by any cleanup job yet | Manual | Add a scheduled delete/anonymise job |
| 20 | Before turning on SMS (Termii) or push (OneSignal), add the provider to the Privacy Policy's sharing list | Not configured in production, so not listed. Google Analytics and Microsoft Clarity were added on 2026-12-22 | privacy.tsx |
| 21 | Complaint targets: reply within 2 working days, resolve within 14 days (stated as aims) | As stated | terms.tsx §11 |
| 22 | NDPC: check whether Yaries Digital Labs must register as a data controller of major importance and file an annual audit | Not done | ndpc.gov.ng |

## Answered

- Bank account: UBA / YARIES DIGITAL LABS / 1031839199
- WhatsApp support: 0806 410 3799
- Abuja drop-off point: Jabi

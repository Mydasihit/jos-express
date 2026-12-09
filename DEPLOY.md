# Deploying Jos Express

Stack: **GitHub** (code) → **Vercel** (hosting, builds on every push) → **Supabase** (database, auth).
The app no longer depends on Lovable Cloud.

## 1. Database (Supabase)

Migrations live in `supabase/migrations/` and run in filename order. Never edit one that
has been applied; add a new file.

Apply pending migrations with the Supabase CLI:

```powershell
bunx supabase link --project-ref <project-ref>
```

```powershell
bunx supabase db push
```

`db push` shows the list of migrations it will run and asks before applying.

Notes on the history:
- `20260708135904_…` wipes demo data (one-way). On a fresh database there is nothing to wipe.
- The pilot migrations (`20261208…`, `20261209…`) are additive and re-runnable.
- `20261209110000_pilot_hold_release_cron.sql` schedules `pilot-expire-holds` every 5 minutes
  with pg_cron. Check it with `select * from cron.job;`.

First super admin: sign up on the site, then run in the Supabase SQL editor:

```sql
insert into public.user_roles (user_id, role)
select id, 'super_admin' from auth.users where email = '<operator email>'
on conflict do nothing;
```

## 2. Hosting (Vercel)

1. Vercel → Add New → Project → import the GitHub repo. Framework preset: **Other**.
   Build command `bun run build`, install command `bun install`. Nitro detects Vercel and
   writes `.vercel/output` itself; leave Output Directory empty.
2. Settings → Environment Variables: add everything in `.env.example` that applies
   (Supabase five are required). Use the **Production** environment.
3. Every push to the production branch deploys. Other branches get preview URLs.

## 3. Paystack (when you have keys)

1. Set `PAYSTACK_SECRET_KEY` and `PAYSTACK_PUBLIC_KEY` in Vercel, then redeploy.
2. Paystack dashboard → Settings → API Keys & Webhooks → Webhook URL:
   `https://<your domain>/api/public/paystack/webhook`
3. Test mode first (`sk_test_…`), with Paystack's test card. Switch to live keys only after
   a test payment shows as Paid on the pilot desk.

With the keys set, every customer pays through Paystack (card, bank transfer, USSD) and no
bank details are shown. With them unset, the site falls back to manual bank transfer.

## 4. SMS (when you have Termii)

Set `TERMII_API_KEY` and `TERMII_SENDER_ID` in Vercel and redeploy. Unset, messages are only
written to the logs.

## 5. Custom domain (later)

Vercel → Project → Settings → Domains → add `josexpress.online`. Vercel shows the DNS records
to set at your registrar (an `A` record for the root, a `CNAME` for `www`). Then set
`PUBLIC_APP_URL` to the domain and redeploy.

## 6. Rolling back

- **Code:** Vercel → Deployments → pick the last good one → **Instant Rollback**. Takes seconds.
- **Database:** migrations are forward-only. The pilot migrations only add columns, tables and
  functions, so old code keeps working against the new schema; rolling back code does not
  need a database rollback. If a migration must be undone, write a new migration that reverses
  it. Supabase Pro keeps daily backups (Database → Backups).

## 7. Tests against a cloud database

```powershell
$env:E2E_SUPABASE_URL="https://<ref>.supabase.co"; $env:E2E_SUPABASE_ANON_KEY="<anon>"; $env:E2E_SUPABASE_SERVICE_ROLE_KEY="<service role>"; bunx playwright test
```

Tests create their own departures on far-future dates and a throwaway admin, and delete both
afterwards.

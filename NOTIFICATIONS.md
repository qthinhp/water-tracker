# Evening check-in notifications 🔔

The nightly "did you save Bubbles?" push. It runs as a **cron on your existing
Cloudflare Worker** — no extra service, no Supabase CLI.

```
Cloudflare cron (every 15 min)
  → Supabase: who has just hit their local check-in time?   (due_daily_summaries)
  → Web Push to each of that person's devices
  → mark the day done so nobody gets two
```

## One-time setup (~10 minutes)

### 1. Database

Run `supabase/migrations/0004_push_subscriptions.sql` in the Supabase SQL Editor.

### 2. Create your notification keys

Web Push identifies the sender with a VAPID keypair. On your computer:

```bash
npx web-push generate-vapid-keys
```

You get a **Public Key** and a **Private Key**. The public one ships in the
site; the private one is a secret and never leaves Cloudflare.

### 3. Cloudflare — build variable (so the site can subscribe)

Worker → **Settings → Build → Variables and secrets** → add:

| Name | Value |
|------|-------|
| `VITE_VAPID_PUBLIC_KEY` | your **public** key |

### 4. Cloudflare — worker secrets (so the cron can send)

Worker → **Settings → Variables and Secrets** (the runtime one) → add as
**Secret**:

| Name | Value |
|------|-------|
| `SUPABASE_URL` | `https://YOUR-PROJECT.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API keys → **service_role** |
| `VAPID_PUBLIC_KEY` | your public key |
| `VAPID_PRIVATE_KEY` | your **private** key |
| `VAPID_SUBJECT` | `mailto:you@example.com` |

> The service_role key bypasses row-level security. It belongs **only** here,
> as a Worker secret — never in the site's build variables or in git.

### 5. Redeploy

Push any commit (or hit Deploy). The cron schedule ships with the worker —
`wrangler.jsonc` already declares `*/15 * * * *`.

### 6. Turn it on, per person

In the site: **⚙️ Settings → Turn on evening check-ins**. Each device opts in
separately. "Send a test notification" proves the device can display them.

## Platform notes

- **Android / Chrome / desktop**: works straight away.
- **iPhone**: Apple only allows web push for sites **installed to the home
  screen** (Share ⬆️ → Add to Home Screen, iOS 16.4+). The Settings card says so
  when it detects an uninstalled iPhone.

## How the timing works

The cron fires every 15 minutes, but nobody gets spammed: the database returns
a user only when their **local** clock has just passed their chosen check-in
time and they haven't been summarised today (`last_summary_date`). So one
notification per person per day, in their own timezone.

## Verifying / debugging

```bash
cd apps/web
npm run test:push     # cross-checks the push crypto against http_ece
```

Cloudflare → your Worker → **Logs** shows each cron run
(`daily-summary: sent N, dropped M`). Dead subscriptions (cleared browser data)
return 404/410 and are deleted automatically.

# Water Tracker

Tap the NFC sticker on your bottle → the website opens → your drink is logged
and your pet floats a little higher. Hit your daily goal and you save them. 🐱💧

**The product is a website** (installable PWA) — no app store, nothing for
friends to install: the sticker on the bottle IS the front door (`/t/{code}`
opens in the phone browser on both iPhone and Android).

Design doc: [`docs/APPROACH.md`](docs/APPROACH.md) ·
Notifications: [`NOTIFICATIONS.md`](NOTIFICATIONS.md)

```
apps/web/       THE PRODUCT — React + Vite + TS web app, sticker-style UI
                (worker/ holds the Cloudflare cron that sends check-ins)
supabase/       tested Postgres schema + RPCs (setup.sql is what you paste)
apps/mobile/    earlier React Native prototype, superseded — kept for reference
preview/        early design mock, superseded by apps/web
```

## 1. Database (~5 min)

1. Create a project at [supabase.com](https://supabase.com) (free tier).
2. **SQL Editor → paste the whole of [`supabase/setup.sql`](supabase/setup.sql)
   → Run.** That one file brings the database to the current schema. It is safe
   on a brand-new project, safe on a partly-migrated one, and safe to run again
   — every statement is idempotent and no data is touched or deleted.
3. **Authentication → URL Configuration**: set **Site URL** to your deployed
   URL, and add `https://YOUR-DOMAIN/**` under **Redirect URLs** (this is what
   makes the emailed sign-in link come back to your site).
4. **Project Settings → API**: copy the Project URL and the **anon** key — they
   go into your host's build variables below.

> **Changing the database?** `supabase/migrations/` is the ordered history,
> `supabase/setup.sql` is what people actually paste — **always update both.**
> `supabase/test/run-local.sh` fails if they drift: it runs the full suite
> against migrations, against setup.sql twice on a fresh database, and against
> setup.sql applied on top of migrations.

## 2. Run it locally

```bash
cd apps/web
cp .env.example .env      # VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm install
npm run dev               # http://localhost:5173
```

## 3. Deploy

Any static host works; `dist/` is the output.

**Cloudflare Workers** (also runs the notification cron — `wrangler.jsonc` is
committed): connect the repo, then set

| Setting | Value |
|---|---|
| Root directory | `apps/web` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Build variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (+ `VITE_VAPID_PUBLIC_KEY` for notifications) |

**Vercel / Cloudflare Pages**: root directory `apps/web`, output `dist`, same
build variables. SPA rewrites are in `vercel.json`.

## 4. Evening check-in notifications

Optional, ~10 minutes: see [`NOTIFICATIONS.md`](NOTIFICATIONS.md). It runs as a
cron on the same Cloudflare Worker — VAPID keys and the Supabase service-role
key go in as Worker secrets, and each person opts in from Settings.

## 5. Stickers 📦

Write `https://YOUR-DOMAIN/t/{code}` to each tag — the app shows the exact link
after you create a bottle.

- **Android**: the site writes tags itself from Chrome (Web NFC) — ✨ New
  sticker → *Write to sticker now*.
- **iPhone / anything else**: use the free **NFC Tools** app once per tag
  (Write → URL → paste, then Other → **Lock tag** so nobody can change it).
- Steel bottle? Regular tags can't be read on bare metal — buy **on-metal
  (ferrite-backed)** stickers.

No stickers yet? The bottle's link works on its own: bookmark it, or use
🍶 My bottles → *Log a sip*.

## Tests

```bash
./supabase/test/run-local.sh   # schema, RLS, timezones, scan idempotency, scheduler
cd apps/web
npm run build                  # typecheck + production build
npm run test:push              # Web Push crypto vs. an independent implementation
npm run test:scan              # double-scan guard
```

CI runs the database suite on every PR touching `supabase/`.

## How sharing works

Nothing to configure. A friend taps your sticker → their phone opens the site →
they sign in and set their own name and fill amount for that same bottle → their
sips log to their account, yours to yours. Row-level security keeps every
person's data private; the sticker is just a public pointer.

# Shiny Flash / ومضة لامعة — backend

Checklist and status after `/replica-backend` (3 Dec 2026, Asia/Dubai). Official public APIs only. Clean-room still applies.

## Project

- Name: `shiny-flash`
- Ref: `gkqbmbkwfxcburaviewr`
- Region: `eu-central-1` (Frankfurt)
- Org: same AEAUCTIONS org (`eklmvtnxqxkprvcmswgd`)
- Tier: free. `get_cost` quoted **$0 / month**. No paid add-ons. The existing **AEAUCTIONS** project (`brhssrprvrcyybycimjy`) was not modified.
- API URL (public): `https://gkqbmbkwfxcburaviewr.supabase.co`
- Created: 3 Dec 2026, 3:03 AM Asia/Dubai

## Migrations

Applied to `shiny-flash` only:

1. `core_loop` — schema from `schema.sql` (19 tables, RLS on every table), tightened `messages_update`, `handle_new_user` trigger on `auth.users`, grants.
2. `security_advisor_fixes` — `pg_trgm` moved to `extensions`; `search_path` pinned; SECURITY DEFINER helpers moved to `private`; trigger functions not executable by `anon` / `authenticated`.
3. `ensure_direct_conversation` — authenticated RPC to create a direct thread and both members (member insert is otherwise self-only).

SQL sources live in `supabase/migrations/`.

## Security advisors

`get_advisors` type `security` after migration 2: **no findings**.

After migration 3, one remaining **WARN** (intentional):

- `authenticated_security_definer_function_executable` on `public.ensure_direct_conversation(uuid)`. Callable only by signed-in users (`REVOKE` from `anon` / `PUBLIC`). The function checks `auth.uid()` and `private.can_exchange` before inserting members. Needed because `conversation_members` insert is self-only.

RLS is enabled on all 19 public tables.

## Auth and data

- Live path when `app/.env` has `VITE_SUPABASE_URL` and a publishable (or legacy anon) key. Keys stay in that local file only; `.env` is gitignored. `.env.example` lists names, no values. The Vite client never receives the service role key.
- Live login: **email + password**. Signup: email, username, display name, password, 13+ birthday (metadata → profile trigger). If the project requires email confirmation, the user confirms then logs in.
- Password reset: `resetPasswordForEmail` (Supabase Auth email).
- Data layer: `src/data/supabaseApi.ts` talks to Auth + Postgres (RLS). Drafts stay in memory until send. Flash media is stored as a data URL in `snaps.media_path` until Storage is added (no paid Storage add-on).
- If env is missing, the app keeps the **mock** store (`src/data/store.ts`), including view-as and demo accounts.

## Wired vs still mock / later

**Wired on the live project:** sign up, log in, log out, email reset, profiles, friend request / accept / ignore / block / unfriend, people search, direct threads (via the RPC), text messages, send / open / replay / screenshot flashes, My Day + viewers, Keeps, settings (name, locale, story privacy, auto-save), reports, Spark increments (trigger), chat/snap expiry jobs (`run_expiry_jobs` + pg_cron every 15 minutes), Supabase Realtime hydrate on core tables, message receipts when a thread is opened.

**Still mock or not on the live backend:**

- View-as, Reset demo, seed accounts (`ibrahim` / `lina` / `zahra`), `?as=` — mock only.
- Push notifications and some notice fan-out rows (friend request / opened / screenshot inserts are still incomplete).
- Phone OTP, Storage buckets, Stripe, Resend, Inngest — not in this slice. Jobs use pg_cron + a session-start RPC instead of Inngest.
- Advisor WARN: `public.run_expiry_jobs` is SECURITY DEFINER callable by `authenticated` (intentional, same class as `ensure_direct_conversation`).

## Security checklist

- [x] secrets only in env vars, `.env*` in `.gitignore`, no service role in the client bundle
- [ ] input validated on the server (zod or similar) on every route — Postgres checks + RLS; no separate server/zod layer yet
- [x] authorisation checked on every read and write (RLS on all public tables). Second-user tests belong in `/replica-test`
- [ ] rate limits on auth, sign up, and anything that sends email or SMS — rely on Supabase Auth defaults only
- [x] webhooks verify signatures — N/A (no Stripe / no custom webhooks in this slice)
- [ ] uploads: size and type limits, served from a separate domain or bucket — data URLs in-row for now
- [x] no user data in URLs or logs — routes use ids; keys are not printed
- [x] dependencies audited (`npm audit` — 0 vulnerabilities at wire-up)
- [ ] privacy policy lists every processor — not written yet

## How to run

```bash
cd /workspace/replica/snapchat/app
npm install
npm run dev
```

Open http://127.0.0.1:5173

- With `app/.env` present (already written on this box): live backend. Create an account with email + password, or sign in.
- To use the fake demo (إبراهيم / زهرة / لينا, password `flash24`, `?as=`): move or rename `app/.env` and restart Vite.

Next: `/replica-test`.

## Deploy (3 Dec 2026, afternoon Asia/Dubai)

Public repo: https://github.com/ibrahimalkhatib63/shiny-flash

Intended Pages URL: https://ibrahimalkhatib63.github.io/shiny-flash/

A production Vite build was pushed (static files only, no `.env`). The client bundle contains the project URL and the publishable key only; `service_role` is not present.

GitHub Actions cannot enable Pages (`403 Resource not accessible by integration`). The owner must set Settings → Pages → Source: GitHub Actions, then re-run the **Deploy GitHub Pages** workflow.

There is no Supabase MCP tool to set Auth Site URL / redirect URLs. Set them in the dashboard after Pages is live.


## Jobs and Realtime (5 Dec 2026, 12:07 Asia/Dubai)

Migration `jobs_streaks_realtime` + `messages_tombstone_payload` on project `gkqbmbkwfxcburaviewr`.

- Trigger `snap_deliveries_apply_streak` → `private.apply_flash_streak`.
- `select cron.job`: `sf-expiry-jobs`, `*/15 * * * *`, `select private.run_expiry_jobs()`.
- Realtime publication includes messages, snap_deliveries, friendships, streaks, notifications, conversations, story_items, story_views, message_receipts (replica identity full).
- Client: `boot()` calls `run_expiry_jobs` once per login and subscribes with a 400ms hydrate debounce.

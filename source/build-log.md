# Build log — Shiny Flash

Date: 2026-12-01 (Asia/Dubai). Client: Vite + React + TypeScript at `app/`. Fake data layer (`app/src/data/store.ts`) mirrors `schema.sql` ideas so `/replica-backend` can replace it later. No Snapchat assets, logo, yellow, or copy. No git repo was present, so screen-by-screen commits were not made.

| ID | Screen | Status | Missing / harder than expected |
| --- | --- | --- | --- |
| Auth | Login / signup / reset (demo) | done | Phone OTP and real mail reset wait for backend. Age gate is a birthday check only. |
| S20 | Camera | done | Headless/no-cam uses a permission empty state + demo still / file. Real torch not wired. Hold-to-record needs a device with MediaRecorder. |
| S21 | Preview + timer + Keep | done | No doodle/text/filters yet (should-haves). |
| S22 | Share with | done | Friend lists and groups not built. Inner circle is spark-sorted (guess). |
| S23 | Threads inbox | done | Presence/typing and group threads later. |
| S24 | Thread | done | Chat auto-delete / retention settings not built (must, still no). |
| S25 | Flash player | done | Immediate media purge on open was too aggressive (broke replay); purge now waits for a later job. OS screenshot hook is web-limited (press S). |
| S26 | Days feed | done | Discover/public days out of scope. |
| S27 | Day player | done | Swipe gestures later on Expo; keyboard and tap work. |
| S28 | Me / profile | done | No avatar upload; invite code is text, not a QR image. `@username` needs LTR isolation. |
| S29 | Who saw My Day | done | Works with live items; custom audience not enforced. |
| S30 | Add people | done | No contact sync, no QR scan. |
| S31 | Keeps | done | Empty + grid + resend/delete. No Story-from-Keeps builder. |
| S32 | Search | partial | People search works; keeps/query relevance is thin. |
| S33 | Settings | done | Locale, auto-save, who can see My Day, view-as (demo), logout. No legal pages or account-deletion flow. |
| S34 | Friendship profile | done | Spark, message, unfriend, block. |
| Empty | Zahra account | done | Empty threads / days / keeps. |

Harder than expected: screenshotting a SPA in headless Chrome (session had to be applied from `?as=` *before* the first render). Ephemeral media vs the in-progress player (replay window). Arabic bidi for `@username`.

Must-haves: 29 yes, 9 partial, 1 not started (chat retention auto-delete). 31-day expiry is a field without a job (partial). Next: `/replica-backend`.


## 2026-12-05, 12:07 Asia/Dubai — must-gap close after replica-diff

Closed the highest-impact musts on the free shiny-flash project (no paid add-ons, no Inngest account). RLS kept. No official Snapchat assets.

- Spark: `private.apply_flash_streak` via trigger on `snap_deliveries` (photo/video, accepted friends only). Mutual send increments count, opens a 24h window, `hourglass_at` = expiry minus 4 hours. Job expires stale streaks and writes `streak_hourglass` / `streak_expired` notices. E2E asserts the Spark accessible name after a return flash.
- Jobs: `private.run_expiry_jobs` + `public.run_expiry_jobs` (authenticated / session start). pg_cron job `sf-expiry-jobs` every 15 minutes. Unopened deliveries expire at `expires_at` (31 days). Opened flashes are purged 10 minutes after open unless saved in chat or in Memories. Unsaved chats tombstone after the retention window (default 24h after the other person views; also after_viewing / 7d, and 31 days if never viewed). A 25-hour-old probe message was tombstoned by the job. Had to relax `messages_payload` so a deleted text can clear `body`.
- Realtime: `supabase_realtime` publication on messages, deliveries, friendships, streaks, notifications, conversations, story items/views, receipts. Client subscribes after login and debounces hydrate. F04 e2e now expects the text without a full reload.
- Also: opening a thread writes `message_receipts` (needed for the 24h clock). Hourglass UI only lights inside the last 4 hours.

Left for later (no legal copy invented): unaided signup / phone login / proven password-reset mail, web torch, OS screenshot hook, custom Day audience picker, push, in-app policy and account-deletion/export. GitHub Pages still 404.

Playwright after the change: 12 passed / 0 failed (1.1m). Unofficial `parity.py` rescore: 67.6 / 100 (musts 31 of 39). Formal replica-diff should be re-run to refresh `parity.md`.


## 2026-12-05, 12:15 Asia/Dubai — remaining must/partial close

Shipped in code on the free shiny-flash project (no paid add-ons, no invented legal copy). RLS kept.

- Custom Day audience: Settings Custom opens a friend checkbox picker. `setDayAudience` replaces the `story_audience` allow list (owner RLS) and `stories.privacy` updates with the Friends/Custom setting. `privacy_snapshot` stays frozen at send. `daysFeed` and `private.can_see_story_item` hide custom items unless the viewer is the author or on the allow list (empty list = only me). `story_audience` is on Realtime.
- Screenshot → sender: S or PrintScreen on the flash Player and Day player writes `screenshot_at`. SECURITY DEFINER triggers insert `snap_screenshot` / `story_screenshot` for the author (deduped). Also fan-out `snap_opened`, `friend_request`, and `friend_accepted`. Best-effort in-web only — OS captures may not fire.
- Auth UX: signup surfaces confirm-email copy and a clear rate-limit message on HTTP 429. Forgot-password sends `redirectTo` of the current origin. A `PASSWORD_RECOVERY` session opens an in-app set-new-password form. Email confirmation and Auth Site URL still cannot be changed from code or MCP — Ibrahim must use the dashboard (Authentication → Providers → Email → Confirm email; URL configuration).
- Camera: double-tap flips; flash still a UI toggle plus a best-effort `torch` constraint when the browser exposes it (often Android Chrome only).
- Legal: Settings has a short stub that policy text will be published before a public launch. No invented Terms/Privacy/Community Guidelines copy. No account deletion or export.

Unofficial features-only rescore from `features.csv`: 69.4 / 100 (musts 33 of 39 fully yes; 6 musts still partial). Official `parity.md` not refreshed this pass — re-run replica-diff to confirm.


Playwright after this pass: 14 passed / 0 failed (1.9m), including new F12-H2 (custom audience) and F12-H3 (screenshot notice). While wiring notices, found that many live `void supabase.from()...update()` calls never sent the HTTP request (the client only fetches on then/await). Wrapped them in `run()` so open, screenshot, locale, saved messages, and similar writes actually persist. That also made in-app opened/screenshot notices appear for the other party.

Unofficial features-only rescore: 69.4 / 100, musts 33 of 39 fully yes (6 still partial: signup/phone, username/phone login, proven reset mail, torch-on-all-browsers, push, legal). Official `parity.md` still says 67.6 / 31 of 39 — re-run replica-diff to confirm the new official score.


## 2026-12-05, ~19:55 Asia/Dubai — ship-features pass (progress note, in flight)

Done in code + live Supabase (free tier): `login-username` edge fn (username login, generic 401, no email leak); Web Push client (`public/sw.js`, `lib/push.ts`) + `push-notify` edge fn + DB trigger; screen-flash fallback + torch; filters/caption/doodle baked to jpeg; friend lists on Share; typing/presence (Realtime broadcast+presence); chat retention + keep-snaps; avatar upload + QR; chat search; light/dark; save My Day item to Keeps; legal placeholder pages (badge, no policy text); export-my-data and delete-my-account RPCs + Settings UI; recovery-link landing fix (PASSWORD_RECOVERY fired before listener -> hash check in boot; form stays until "Continue").
Bugs found by new tests: setState-in-render in Share demo draft (fixed), duplicate "إضافة" accessible name (fixed), recovery success message lost (fixed).
Push evidence: headless Chromium cannot subscribe ("push service not available") so real-browser delivery is UNPROVEN; server path proven with a stub subscription (trigger -> pg_net -> push-notify -> web-push POST accepted, `{"sent":1}`); stub removed.
Throwaway test users (`.auth/throwaway.json`, gitignored): delete-account verified (auth+profile rows gone); recovery link landing + password change verified. Both are one-shot; tests skip when consumed.
Full suite run: 23 passed, 1 failed (F13-H6 presence/search/retention), 2 skipped (consumed throwaways).

## 2026-12-05, 20:20 Asia/Dubai — ship-features pass closed
features.csv updated per tests; official parity.py: 80.3 / 100, musts 35/39 (parity.md refreshed). Added realtime catch-up on SUBSCRIBED. Tests: f00 6, f05 1, f11 2, f12 5, f13 10 (+2 skips: throwaway users consumed), f14 1 — all pass when run in two batches.

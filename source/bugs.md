# Bugs: Shiny Flash / ومضة لامعة

Build: uncommitted local tree under `/workspace/replica/snapchat/app` (no release commit)  
Date: 2026-12-05, 11:52 Asia/Dubai  
Env: Playwright Chromium, Pixel 7 (390×844), `http://127.0.0.1:5173` + live Supabase `shiny-flash` (`gkqbmbkwfxcburaviewr`). GitHub Pages was not tested (public URL 404).

Only reproduced issues are listed. Open S1: none.

### BUG-001: RLS policy cycle on snaps and snap_deliveries (infinite recursion)

- Severity: S1
- Flow / case: F00-H1 / F11-N1 (hydrate after login)
- Screen: any signed-in shell
- Build: pre-fix schema  Browser / device: Playwright Chromium, Pixel 7

Steps
1. Sign in as a confirmed user against the live project.
2. The client hydrates with `GET /rest/v1/snaps` (and deliveries).

Expected: snaps and deliveries return the caller's allowed rows.
Actual: Postgres `42P17` infinite recursion, HTTP 500. Login reached the camera but data load failed; isolation/core-loop tests could not proceed.
Evidence: earlier Playwright runs failed on 5xx during hydrate; advisor/recursion error on `snaps` ↔ `snap_deliveries` policies.
Suspected cause: `snap_deliveries` policies queried `snaps` under RLS while `snaps_recipient_read` queried `snap_deliveries`.
Status: fixed in local migration `supabase/migrations/20261205_rls_no_recursion.sql` (applied as `rls_no_recursion`). Adds `private.snap_author_id(uuid)` SECURITY DEFINER and rewrites delivery policies. After apply: login, RLS API cases, and the full e2e suite pass. No open S1.

### BUG-002: Stale hydrate wipes an in-progress camera draft

- Severity: S1
- Flow / case: F01-H1
- Screen: Preview (`/preview`)
- Build: pre-fix `src/data/supabaseApi.ts`  Browser / device: Playwright Chromium, Pixel 7

Steps
1. Sign in, add a friend, reload the shell (which starts `boot()` + `onAuthStateChange` hydrates).
2. On the camera, tap «استخدم صورة تجريبية» so Preview appears (timer radiogroup visible).
3. Wait for the in-flight hydrate to finish, or proceed to Keep / Share.

Expected: the draft stays until the user sends or discards it.
Actual: a hydrate that captured `draft = null` at start completed later and emitted `draft: null`. Preview redirected to `/`. Playwright then timed out waiting for «احفظ» or «شارك مع» while the page showed the camera permission UI.
Evidence: `/workspace/replica/snapchat/bugs/preview-share-fail-1.png`, `keep-fail-1.png`; F05 core-loop timeout before the fix.
Suspected cause: `hydrate()` snapshot local fields at start; `boot()` and `onAuthStateChange` run concurrent hydrates after reload/token events.
Status: fixed in `app/src/data/supabaseApi.ts` (hydrate sequence counter; emit uses current `state.draft` / toast / locale). Core-loop e2e passes after the fix (30.5s).

### BUG-003: Navigate during render on Preview and Share

- Severity: S3
- Flow / case: F01-H1
- Screen: Share (`/share`)
- Build: pre-fix Preview.tsx / Share.tsx  Browser / device: Playwright Chromium, Pixel 7

Steps
1. Complete a send from Share (`sendDraft` clears the draft, then navigates to `/threads`).
2. Share re-renders with `draft == null` and called `nav('/', { replace: true })` during render.

Expected: no React warnings; redirect happens in an effect.
Actual: console error `Cannot update a component (BrowserRouter) while rendering a different component (Share)`. The send itself succeeded; the e2e guard failed on the console error.
Evidence: Playwright F05-H1 after the loop assertions, `expectNoGuardErrors`.
Status: fixed in `app/src/screens/Preview.tsx` and `Share.tsx` (`useEffect` redirect). Suite green.

### BUG-004: Public signup cannot finish unaided (email confirmation + rate limit)

- Severity: S3
- Flow / case: F00-E1, F00-E3, F00-E4
- Screen: Signup / login
- Build: current Auth settings  Browser / device: Playwright + Auth API

Steps
1. Submit signup with a real-looking email (Mailinator works; `@example.com` is rejected as `email_address_invalid`).
2. Observe the response, then try several signups in a row.

Expected: for a test/staging app, a usable session or a clear confirm-email path the user can complete.
Actual: confirmation is ON, so signup returns HTTP 200 with no session; the user stays on signup. After a few public signups the API returns HTTP 429. Test accounts B and C had to be inserted already-confirmed (credentials only in gitignored `app/e2e/.auth/`).
Evidence: F00-E1 e2e pass (asserts no entry into the app); earlier API probes for invalid email and 429.
Status: open (project Auth configuration, not a client crash). Workaround: confirm in the dashboard or SQL, or disable confirmation on this free project if Ibrahim wants public self-serve signup.

### BUG-005: No live updates; the other person must reload

- Severity: S3
- Flow / case: F05-H1, F01-H1, F03-H1, F04-H1
- Screen: People, Threads, chat
- Build: current client  Browser / device: Playwright Chromium, Pixel 7

Steps
1. User A sends a friend request, a flash, or a text.
2. User B stays on an already-open shell with no refresh.

Expected: B sees the request / flash / text arrive (realtime or short polling).
Actual: nothing appears until B reloads (or the test calls `goto` / `reload`). Documented in the core-loop spec comments.
Evidence: e2e only passes when the other context reloads after accept/send/text.
Status: fixed 2026-12-05 — Supabase Realtime + debounced hydrate in `supabaseApi.ts` boot(). F04 e2e waits for the new text without a full reload.

### BUG-006: Spark / streak count does not increment

- Severity: S2
- Flow / case: F09-H1
- Screen: Thread
- Build: current backend  Browser / device: not a dedicated passing e2e

Steps
1. Mutual accepted friends send photo flashes (core loop sends A→B; streak would need a return flash and a job/RPC).
2. Open the thread and look for a Spark count.

Expected: the streak increments and shows on the thread, per the v1 recon loop.
Actual: streak increment, notification fan-out, and 31-day / chat-expiry jobs are not wired to a scheduled runner (service-role / unscheduled). No passing F09 e2e.
Evidence: backend notes from the replica-backend stage; F09-H1 marked fail / known gap in `test-plan.md`.
Status: fixed 2026-12-05 — delivery trigger increments when both friends send a photo/video flash; hourglass 4h before expiry; job expires stale streaks. F09 covered in the core-loop e2e.

### BUG-007: Duplicate Send controls on Share (visible + screen-reader button)

- Severity: S4
- Flow / case: F01-H1
- Screen: Share
- Build: current Share.tsx  Browser / device: Playwright Chromium

Steps
1. Open Share with a draft and at least one recipient or My Day selected.
2. Query `getByRole('button', { name: 'إرسال' })`.

Expected: one send control.
Actual: two matches — `.send-btn.lg` with `aria-label="إرسال"` and a visually hidden `<Btn>إرسال</Btn>`. Playwright strict mode failed until the test used `getByLabel('إرسال')`.
Evidence: F05-H1 strict-mode error before the selector change; `Share.tsx` footer + `sr-only` Btn.
Status: open (cosmetic / a11y duplicate). Send still works.

## To check (not fully reproduced as bugs this run)

- F03-E1 one-replay window: not exercised as a dedicated case (open-once to «تمت المشاهدة» was seen).
- F10-H1 report control / «وصل البلاغ» toast: no dedicated pass.
- Logged-out `GET /rest/v1/profiles` returns 401 because anon cannot execute `private.is_blocked` (search is designed for signed-in users).
- GitHub Pages still not enabled; public URL 404. Out of this test stage.
- Auth Site URL still needs a dashboard set once Pages is live (no MCP tool for that).


## 2026-12-05 must-gap close

BUG-005 (no live updates) and BUG-006 (Spark increment) are fixed as above. Chat 24h auto-delete, opened-snap purge after the 10-minute replay window, and 31-day unopened expiry now run in `private.run_expiry_jobs` (pg_cron every 15 minutes + session start). A 25-hour-old probe message was tombstoned by the job. Open S1: none. Open S2: none from this set. Remaining open: BUG-004 (email confirmation / signup 429), BUG-007 (duplicate Send control), plus unbuilt must partials (phone/torch/legal/custom audience/push/OS screenshot).


## 2026-12-05 remaining must/partial close

Closed in product code: custom Day audience picker (F12-H2), in-web screenshot notice to the sender (F12-H3), password-recovery landing, signup rate-limit / confirm copy, notice fan-out for opened flashes and friend events, double-tap camera flip, best-effort torch.

Still needs Ibrahim (dashboard, not doable from MCP or this repo):
- Authentication → Providers → Email → Confirm email, if unaided signup should create a session without a confirm link (BUG-004 remains while this stays ON).
- Authentication → URL configuration: Site URL and redirect URLs, especially after GitHub Pages is enabled, so reset/confirm links land on the live app.
- Legal copy: Privacy policy / Community Guidelines must be written or supplied by Ibrahim; this build only shows a stub. Account deletion / data export not shipped.

Open bugs unchanged: BUG-004 (confirm + 429 — UX is clearer, policy still ON), BUG-007 (duplicate Send). No new S1/S2. Torch stays best-effort. No push. No phone OTP.


Also fixed a live-write bug: un-awaited Supabase builders (`void db().from().update()`) were not executing, so opened-at / screenshot_at often never reached the database even though the UI updated. `run()` now forces those requests. F12-H3 and the opened-flash notice on Me now pass.

F00-E1 now also accepts the new rate-limit copy («محاولات كثيرة»). Confirm-email toggle remains dashboard-only (BUG-004).


## 2026-12-05 ship-features pass

Fixed: BUG-008 (S3) PASSWORD_RECOVERY fired inside supabase-js init before our listener, so emailed recovery links never opened the set-password form → boot now detects `type=recovery` in the hash; success message was unmounted at once → form stays until Continue. BUG-009 (S3) `/share?demo=1` called startDraft during render (React warning) → moved to an effect. BUG-010 (S4) duplicate "إضافة" accessible name on People → QR button labelled. BUG-011 (S3) realtime events missed before the channel was ready → catch-up hydrate on SUBSCRIBED.
Known: back-to-back full Playwright runs (~30 password logins) hit Supabase Auth throttling and login hangs; run in two batches or wait ~5 minutes. Web Push real-browser delivery unproven (headless Chromium has no push service). Open still: BUG-004, BUG-007.

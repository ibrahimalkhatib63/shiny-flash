# Parity report: Shiny Flash / ومضة لامعة vs Snapchat (core loop)

Date: 2026-12-05, 20:20 Asia/Dubai  
Stage: replica-diff (official re-run after the ship-features pass)  
Previous official pass: 12:09 Asia/Dubai — 67.6 / 100, must-haves 31 of 39.  
Clone: local Vite app (`app/`) + live Supabase `shiny-flash` (`gkqbmbkwfxcburaviewr`). GitHub Pages still not enabled.  
Original: public Help Center, App Store, logged-out web only. No Snapchat login, no assets copied.  
Tools: `/home/box/replica-skill/replica-diff/parity.py` (official score). Layout diff not folded in (authenticated original screens cannot be captured without logging in).  
E2E: Playwright 25 tests (+2 consumed-throwaway skips). All passed; run in two batches because back-to-back full runs trip Supabase Auth login throttling (see build-log).

## Verdict: not shippable (score gate passed, must-have gate not)

**Overall parity (official, features only): 80.3 / 100** (up 12.7 from 67.6).  
Must-haves fully done: **35 of 39**. The 4 left are `partial`, none is a raw `no`.

- Score gate (80+): **passed**, narrowly (80.3). It rests on rows backed by tests; nothing was changed dishonestly. Push is counted `partial`, not `yes`.
- Open bugs: no S1, no S2. S3 BUG-004 (confirm-email policy) and S4 BUG-007 remain.
- Skill rule: shippable needs *all* musts done. Four musts are blocked on things only Ibrahim can decide or supply:
  1. Sign up with phone (paid SMS provider + his yes), or descope phone → onboarding and login rows become `yes` (+3 musts).
  2. Real legal text (privacy / guidelines / terms) → legal row `yes`. Delete-account and export work already.
  3. Real-browser push delivery proof (needs a real Chrome/Firefox, not headless) → notifications row `yes`.

## What closed this pass
Password recovery (landing + new password proven), flash/torch fallback (screen flash proven), username login, delete-account + export-my-data, placeholder legal pages, creative tools + filters, friend lists, typing/presence, conversation retention + keep-snaps, profile/avatar/QR, chat search, light/dark, save My Day item to Keeps. QR scan is still partial (camera scan untestable headless).

## Feature score (parity.py)

## Parity: 80.3 / 100

features 80.3  (74 counted, must-haves 35 of 39 done)

Not shippable yet: 4 must-have features are not done.

## By area, weakest first
- profile                        0.0  (1 features)
- content                        0.0  (1 features)
- map                            0.0  (1 features)
- monetization                   0.0  (1 features)
- onboarding                    50.0  (1 features)
- notifications                 50.0  (1 features)
- legal                         50.0  (1 features)
- streaks                       60.0  (3 features)
- auth                          75.0  (2 features)
- stories                       80.8  (10 features)
- friends                       81.0  (9 features)
- memories                      81.2  (7 features)
- chat                          81.8  (19 features)
- send                          85.7  (3 features)
- camera                        96.0  (10 features)
- privacy                      100.0  (1 features)
- safety                       100.0  (1 features)
- i18n                         100.0  (1 features)
- ui                           100.0  (1 features)

## Missing, in build order
- [must] auth: Log in with username email or phone, partial  (Email OR username + password work (login-username edge fn, F13-H1/N1). Phone login needs a paid SMS provider; not built.)
- [must] legal: Privacy policy Community Guidelines and account deletion / data export hooks, partial  (Placeholder pages (/legal/*, marked 'not legal text', F13-H2) + working export-my-data (F13-H3) and delete-account (F13-H10, data verified gone). Real policy/guidelines/terms text must come from Ibrahim; none invented.)
- [must] notifications: In-app and push notifications for new Snaps Chats friend requests and Story views, partial  (In-app list+badge+Realtime, now incl. chat_message/story_view notices. Web Push built (sw.js, push-notify fn, trigger); server send proven vs stub endpoint; real-browser subscribe/delivery UNPROVEN (headless Chromium: push service not available).)
- [must] onboarding: Sign up with email or phone and password, partial  (Email + username + password + age gate work live. Phone leg needs a paid SMS provider and Ibrahim's yes; not built.)
- [should] chat: Group Chat and sending a Snap to a Group, no  (send and deletion articles cover Groups)
- [should] chat: Voice note in Chat, no  (widely documented in public guides; confirm in a logged-in session)
- [should] friends: Optional contact-sync Find Friends with clear consent and delete-synced-contacts, no  (Add Friends article; privacy-sensitive; off by default in the clone)
- [should] memories: Build a Story from selected Memories, no  (https://help.snapchat.com/hc/en-us/articles/7012411359636-How-do-I-create-a-Story-from-Memories)
- [should] stories: Private or Custom Story for a chosen audience, no  (public help covers Private / Shared Stories at a high level)
- [should] stories: Shared or Group Story that several friends can post to, no  (deletion article: 1000-snap cap; members save only their own Snaps)
- [should] friends: Add a friend by scanning a QR code (original design not Snapcode trade dress), partial  (Own QR shown (sf:add:<username>) and add-by-code field works (F13-H7). Camera scanning uses BarcodeDetector where available; untestable headless.)
- [should] send: Best Friends ranking (up to eight) pinned on Send To, partial  (How to Use Snapchat; ranking algorithm is a guess Inner circle is spark-sorted, cap 8, shown on S22.)
- [could] camera: Realtime AR Lenses (face and world), no  (hard; do not import the community Lens catalogue)
- [could] chat: In-app AI chatbot, no  (My AI is out of scope; their model and retention rules are not ours)
- [could] chat: Location sticker or meetup in 1:1 Chat, no  (What can I send in Chat)
- [could] chat: Slim web Chat client (later), no  (web.snapchat.com is login-gated; not mapped)
- [could] chat: Voice and video calls (including group), no  (App Store: video chat up to 16; out of v1 slice)
- [could] content: Submit or watch a public short-video feed (Spotlight), no  (out of this core-loop rebuild; public web viewer already mapped in the 2026-11-03 pass)
- [could] friends: Friendship profile charms and private shared history, no  (App Store Friendship Profile; not required for the core loop)
- [could] map: Map with optional live location and Ghost Mode, no  (out of this core-loop rebuild)
- [could] memories: My Eyes Only passcode vault inside Memories, no  (https://help.snapchat.com/hc/en-us/articles/7012317537556-How-does-My-Eyes-Only-work)
- [could] monetization: Paid subscription extras (boosts custom icons extra replays), no  (Snapchat+; not the core loop)
- [could] profile: Avatar / cartoon character system with original art, no  (Bitmoji is licensed third-party art — skip their assets)
- [could] stories: Public Story / follow creators / Discover publisher shows, no  (licensed / network content; out of core slice)
- [could] streaks: Group Chat Streaks, no  (mentioned in the Streaks article (most members must Snap daily))
- [could] streaks: Paid streak restore, no  (listed as IAP on the App Store; skip in v1)

## Left out on purpose (not scored)
- Official Snapchat wordmark logo Snapcode design or marketing copy: rebuild features and UX patterns only
- Bitmoji characters and Friendmoji art: licensed catalogue you cannot ship
- Community Lens catalogue Lens Studio and Camera Kit content: their creative network is not yours
- Licensed music catalogue and Original / publisher shows: licensed content
- Existing Snapchat social graph and any account's private activity: public sources only; never log in to or probe someone else's account
- Ads Manager ad network and business tools: out of the core loop
- Spectacles or other hardware: hardware

## Behaviour differences worth keeping in mind
- Flash on a front camera lights the screen (the original uses a front flash too); torch only where the browser exposes it.
- Typing/presence use Realtime broadcast, no DB writes.
- Edits (caption/doodle/filters) are baked into a jpeg; video is not edited.
- Media lives as data URLs in Postgres (free tier); a storage bucket is the scale-up step.

## Top five to build next
1. Decide phone: descope or provide a paid SMS provider.
2. Legal text from Ibrahim, then flip the legal row.
3. Verify web push in a real browser with the HTTPS deploy (needs Pages or another host).
4. Group chat + group snaps (should, +2).
5. Voice note in chat (should, +2; needs a `voice` message kind).

Next stage: **replica-build** for the four blocked musts (not replica-entrepreneur until all musts are done).

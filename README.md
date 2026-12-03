# ومضة لامعة / Shiny Flash

Clean-room web client for the Snapchat core loop (camera, send, threads, days, friends, keeps). Fresh code, tokens, and copy — no Snapchat assets or branding.

This repository hosts the **production static build** on GitHub Pages.

**Live app:** https://ibrahimalkhatib63.github.io/shiny-flash/

Sign up or log in with email and password. The app talks to the shiny-flash Supabase project (publishable key only; no service role in this repo).

If you open a path such as `/login` directly, GitHub Pages serves `404.html`, which returns you to the app so the client router can take over.

## Supabase Auth

In the Supabase dashboard for project `gkqbmbkwfxcburaviewr`, set:

- Site URL: `https://ibrahimalkhatib63.github.io/shiny-flash`
- Redirect URLs: `https://ibrahimalkhatib63.github.io/shiny-flash`, `https://ibrahimalkhatib63.github.io/shiny-flash/**`

Email confirmation and password-reset links will not return to this site until those URLs are saved.

# ومضة لامعة / Shiny Flash

Clean-room web client for the Snapchat core loop (camera, send, threads, days, friends, keeps). Fresh code, tokens, and copy — no Snapchat assets or branding.

This repository hosts the **production static build** for GitHub Pages (publishable/anon Supabase key only; no service role and no `.env`).

**Intended live URL:** https://ibrahimalkhatib63.github.io/shiny-flash/

## One-time: enable GitHub Pages

The site files and the deploy workflow are already on `main`. GitHub Actions cannot turn Pages on by itself (the token gets HTTP 403). Do this once, while signed in as the repo owner:

1. Open [Settings → Pages](https://github.com/ibrahimalkhatib63/shiny-flash/settings/pages).
2. Under **Build and deployment**, set **Source** to **GitHub Actions** and save.
3. Open [Actions → Deploy GitHub Pages](https://github.com/ibrahimalkhatib63/shiny-flash/actions/workflows/pages.yml) and click **Run workflow** (branch `main`).

When the run is green, the app will be at the URL above. Sign up or log in with email and password.

Direct routes such as `/login` are handled by `404.html`, which returns the visitor to the app so the client router can take over.

## Supabase Auth

In the Supabase dashboard for project `gkqbmbkwfxcburaviewr`, set:

- Site URL: `https://ibrahimalkhatib63.github.io/shiny-flash`
- Redirect URLs: `https://ibrahimalkhatib63.github.io/shiny-flash`, `https://ibrahimalkhatib63.github.io/shiny-flash/**`

Email confirmation and password-reset links will not return to this site until those URLs are saved.

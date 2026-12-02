# LEO

LEO is a React/Vite student learning website with Supabase authentication, an admin-managed course catalogue, Telegram group importing, and a Python Telegram media gateway.

## Project structure
- `src/` — React website, student UI, admin dashboard and media player
- `supabase/leo_complete_setup.sql` — canonical idempotent database setup
- `render_backend/` — Telegram MTProto gateway for Render
- `TELEGRAM_RENDER_SETUP.md` — Telegram account and backend configuration
- `DEPLOY_RENDER_FROM_ZERO.md` — beginner deployment walkthrough
- `ADMIN_SETUP.md` — admin and catalogue management

## Run locally
1. Copy `.env.example` to `.env.local` and fill in the Supabase URL and publishable/anon key.
2. Run `npm install`.
3. Run `npm run dev`.

## Build
Run `npm run build`.

## Hosting
The Render Blueprint in `render_backend/render.yaml` requests the Free tier. Free services may sleep and have limited bandwidth/resources; large-file streaming to many students is not guaranteed. The frontend can be deployed as a Cloudflare Pages static site.

Never commit `.env` files, Telegram session strings, API hashes, or other credentials.

## Start with an empty course catalogue

The setup SQL no longer seeds or migrates any old course folders or batches. If your existing Supabase project already contains old folders/batches, run `supabase/RESET_OLD_CATALOGUE.sql` once in Supabase SQL Editor. This removes all batch rows, folder rows, and student batch grants while preserving student accounts, profiles, and admin roles. Then create your new folders and batches from the LEO Admin Dashboard.

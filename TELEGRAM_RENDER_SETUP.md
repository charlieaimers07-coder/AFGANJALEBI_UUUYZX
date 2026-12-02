# LEO Telegram MTProto + Render setup

This version keeps the actual lecture/PDF bytes in Telegram. Supabase stores only the LEO catalogue and Telegram message references (chat ID + message ID + media metadata). The Render service accesses the Telegram account through Telethon and streams media with HTTP byte-range support for browser video seeking.

## What the admin dashboard now does

- **Telegram Import**: lists groups/channels visible to the Telegram account configured on Render, selects a target LEO batch, imports up to 2,000 recent messages, and automatically organises short text-only heading posts as subjects, video posts as lectures, and PDF posts as notes.
- **Visual batch builder**: create subjects, lectures and PDFs using ordinary fields; no raw JSON editor is needed.
- **Copy batch**: duplicates the batch structure and Telegram message references into a new inactive batch. It does not duplicate the media bytes.
- Students still need an active batch grant. The backend checks the signed-in LEO user and batch permission before issuing short-lived playback tickets.

## 1. Telegram API credentials and session

1. Sign in to your own Telegram account and visit `https://my.telegram.org`.
2. Open **API development tools** and create an application. Keep the `api_id` and `api_hash` private.
3. On your own Windows PC, install Python 3.11 or newer.
4. Open a terminal in `render_backend` and run:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   python generate_session.py
   ```

5. Enter your phone number, Telegram login code and (if enabled) two-step verification password. The script prints a **Telegram session string**. This string is equivalent to account access. Do not send it to anyone, paste it into chat, commit it to GitHub, or put it in the website environment.

## 2. Deploy the backend on Render

1. Push the project to a **private** GitHub repository. Never commit `TELEGRAM_SESSION`, `api_hash`, Supabase service-role keys or `.env` files.
2. In Render, create a new **Blueprint** from the repository and select `render_backend/render.yaml` (or create a Python web service with root directory `render_backend`).
3. Add these environment variables in Render:
   - `TELEGRAM_API_ID` — API ID from my.telegram.org
   - `TELEGRAM_API_HASH` — API hash from my.telegram.org
   - `TELEGRAM_SESSION` — session string generated locally
   - `SUPABASE_URL` — same project URL as the LEO frontend
   - `SUPABASE_ANON_KEY` — Supabase publishable/anon key (not service-role)
   - `MEDIA_SIGNING_SECRET` — long random secret; Render can generate it
   - `WEB_ORIGIN` — exact deployed LEO website origin, e.g. `https://leo.example.com` (no trailing slash)
4. Deploy. Open `https://YOUR-SERVICE.onrender.com/health`. It should return `ok: true` and `telegram_connected: true`.

**Hosting note:** the included Render Blueprint uses the Free instance tier to target ₹0 hosting. Free web services can spin down and are not suitable for guaranteed uninterrupted 1 GB media playback. Bandwidth and concurrency are limited; monitor usage. Telegram bandwidth, Render outbound bandwidth and concurrent streams can also incur limits/costs.

## 3. Configure the LEO website

Set these frontend environment variables in your website host (or `.env.local` for local testing):

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
VITE_LEO_GATEWAY_URL=https://YOUR-SERVICE.onrender.com
```

Rebuild/redeploy the Vite frontend after setting them. Do not add Telegram credentials or Supabase service-role key to any `VITE_` variable.

## 4. Import groups

1. Sign in to LEO with an admin account.
2. Create a course folder and a target batch in **Course folders** / **Batches**.
3. Open **Telegram Import**, refresh groups, choose your Telegram group and the target batch, then import.
4. The importer reads up to the chosen number of recent messages (maximum 2,000). You can safely import the same group/range again: existing posts are matched by Telegram chat ID + message ID and refreshed in place; new posts are added. Re-importing does not append duplicate lecture or PDF entries.
5. Check the batch and grant student access only after reviewing the subjects, lectures and notes.

## 5. Group organisation rules

For the best automatic result, arrange group posts in this order:

- Send a short text-only subject heading, e.g. `Mathematics`.
- Send that subject's video posts with useful captions.
- Send that subject's PDF posts with captions.
- Send the next subject heading and its media.

The importer uses the latest preceding short text-only post as the subject heading. A video with a caption becomes a lecture; a PDF becomes a note. Other attachments are skipped. This is a deterministic first-pass organiser, not AI understanding; review the result before publishing.

## Security and operational notes

- The personal Telegram session is stored only in Render's encrypted environment variables. Treat it like your Telegram password. Revoke the session from Telegram **Settings → Devices** if it is exposed.
- The backend never exposes the Telegram session to the browser. It validates the LEO Supabase JWT, checks the active profile and batch assignment, then issues a 15-minute signed media URL.
- Do not use a personal account session from multiple services simultaneously. Keep the service private and use your own groups/content only.
- The first implementation uses the selected account's Telegram history and media references. Telegram may invalidate old file references; the backend re-fetches the message before streaming.
- Streaming is not transcoding. The browser must support the original codec/container. Some Telegram videos may need a compatible MP4/H.264 version for broad browser support.
- A single HTTP range stream is supported; test playback and seeking with your largest representative video before inviting students.
- `SUPABASE_SERVICE_ROLE_KEY` is not needed by this implementation. Do not add it unless a future server-only task explicitly requires it.

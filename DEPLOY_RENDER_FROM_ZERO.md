# Deploy LEO on Render from the beginning

This project has two separate deployments:

1. **LEO website** — React + Vite static site. This serves the pages and small frontend assets.
2. **LEO Telegram gateway** — Python + FastAPI web service. This connects to your authorised Telegram account and streams media. Large lecture traffic leaves Render through this service, so it is the important bandwidth cost centre.

Supabase remains the authentication/database service. The video/PDF bytes are not uploaded to Supabase Storage.

## A. Prepare the project on your Windows PC

1. Download and extract the LEO ZIP.
2. Open the extracted `test4` folder in VS Code.
3. Open Terminal → New Terminal. Confirm the terminal is in the folder containing `package.json`.
4. Install and test the frontend:

   ```powershell
   npm install
   npm run build
   ```

5. The production files should appear in `dist`. If the build fails, fix the reported error before deployment.

## B. Put the project in a private GitHub repository

1. Sign in to GitHub and create a **Private** repository, for example `LEO`.
2. In VS Code, open Terminal in the `test4` project folder.
3. Make sure `.env.local`, `.env`, Python `.env` files, Telegram session strings and keys are not committed. The included `.gitignore` should exclude local secrets; check it before pushing.
4. Run:

   ```powershell
   git init
   git add .
   git commit -m "Prepare LEO for Render deployment"
   git branch -M main
   git remote add origin https://github.com/YOUR_GITHUB_USERNAME/LEO.git
   git push -u origin main
   ```

   Replace the repository URL with your own. If Git says a remote already exists, use `git remote -v` to inspect it rather than adding a second one.

## C. Deploy the Telegram gateway first

1. Sign in to Render and connect your GitHub account.
2. Choose **New → Blueprint** and select the private LEO repository.
3. Render should detect `render_backend/render.yaml`. If Blueprint setup is unavailable, choose **New → Web Service**, select the same repository, set **Root Directory** to `render_backend`, **Build Command** to `pip install -r requirements.txt`, and **Start Command** to `uvicorn main:app --host 0.0.0.0 --port $PORT`.
4. The Blueprint in this project requests Render Free. Free services can sleep after inactivity and have limited resources/bandwidth; dependable continuous streaming is not guaranteed.
5. In the service's **Environment** page, add:
   - `TELEGRAM_API_ID` — your Telegram API ID
   - `TELEGRAM_API_HASH` — your Telegram API hash
   - `TELEGRAM_SESSION` — session string generated locally by `python generate_session.py`
   - `SUPABASE_URL` — Supabase project URL
   - `SUPABASE_ANON_KEY` — Supabase anon/publishable key
   - `MEDIA_SIGNING_SECRET` — use Render's Generate option or a long random value
   - `WEB_ORIGIN` — exact website URL, e.g. `https://leo-website.onrender.com`
6. Do not set `TELEGRAM_SESSION`, API hash, or any service-role key in a variable beginning with `VITE_`. Never commit them to GitHub or send them in chat.
7. Deploy and open `https://YOUR-GATEWAY.onrender.com/health`. Confirm it reports `ok: true` and `telegram_connected: true`.

## D. Deploy the LEO website

1. In Render, choose **New → Static Site**.
2. Select the same GitHub repository and branch `main`.
3. Set:
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
4. Add these environment variables to the Static Site's Environment page:
   - `VITE_SUPABASE_URL` — Supabase project URL
   - `VITE_SUPABASE_ANON_KEY` — Supabase anon/publishable key
   - `VITE_LEO_GATEWAY_URL` — full gateway URL, e.g. `https://YOUR-GATEWAY.onrender.com` (no trailing slash)
5. Create the Static Site and wait for the deploy to finish. Render gives it an `https://...onrender.com` address.
6. Copy that exact address into the gateway's `WEB_ORIGIN` variable. Save and redeploy/restart the gateway so CORS allows the website.

## E. Test before inviting students

1. Open the website URL and sign in with the LEO admin account.
2. Open Admin → Telegram Import and refresh the group list.
3. Select a group and target batch; import a small test range first.
4. Import that same range a second time. The backend matches Telegram `chat_id + message_id`: existing lecture/PDF catalogue entries are refreshed in place, while new messages are inserted. It should not create duplicate entries.
5. Assign the test batch to a test student account and verify that account can play the video and open the PDF.
6. Test seeking in a large video. Browser support depends on the original video codec/container.

## F. Updating the website later

After editing files locally:

```powershell
npm run build
git add .
git commit -m "Update LEO"
git push
```

Render automatically redeploys the connected branch if Auto-Deploy is enabled. You can also open the service in Render and use **Manual Deploy**.

## G. Bandwidth planning for large lectures

Bandwidth is based on bytes actually delivered to viewers, not simply the number of people logged in.

- 100 users × 1 GB fully watched/downloaded = **100 GB outbound**.
- 100 users × 0.5 GB watched each = **50 GB outbound**.
- 100 users × 1 GB, twice each = **200 GB outbound**.

Render's current documentation lists 5 GB/month included on Hobby and 25 GB/month on Pro, with public-internet outbound bandwidth over the included amount charged at **US$0.15/GB**. Check your workspace's actual plan and current pricing before going live. Approximate bandwidth-only examples (ignoring taxes, service instance fees and other charges):

- Hobby: 100 GB use − 5 GB included = 95 GB × $0.15 = **$14.25** additional.
- Pro: 100 GB use − 25 GB included = 75 GB × $0.15 = **$11.25** additional.

This is not the full Render bill: the always-on backend instance is a separate cost. Also allow for retries, buffering, seeking, thumbnails and other website traffic. Measure actual use in Render's service Metrics → Outbound Bandwidth and workspace Billing pages.

If 100 people each receive 1 GB within one hour, that is about 800 gigabits total, averaging roughly **222 megabits/second** of outgoing traffic. If they all receive it in ten minutes, the average is about **1.78 gigabits/second**. These are aggregate averages; real peaks can be higher. Confirm the selected instance and platform limits can sustain the concurrency before launching to a large class.

A browser that only watches part of a file normally requests only the byte ranges it needs, but seeking and buffering can add traffic. A full 1 GB playback to each of 100 users should be budgeted as roughly 100 GB, not 1 GB.

## Security notes

- Treat the Telegram session string as equivalent to account access. Store it only as a Render secret. Revoke the session from Telegram Settings → Devices if exposed.
- Do not publish private group content to students unless you have permission to distribute it to them.
- Do not put Supabase service-role keys in the frontend. This gateway uses the user's Supabase JWT and RLS-visible data for access checks.
- Render web services have an ephemeral filesystem by default. This implementation streams Telegram media and should not rely on local files persisting between deploys.

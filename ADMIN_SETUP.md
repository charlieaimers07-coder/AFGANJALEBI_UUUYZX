# LEO Admin Setup

## Initial setup
1. Create a Supabase project and configure the frontend environment variables from `.env.example`.
2. Run `supabase/leo_complete_setup.sql` once in the Supabase SQL Editor. It is designed to be safely rerun.
3. Register your own LEO account and verify its email OTP.
4. Promote that account to admin in the Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin'
where lower(email) = lower('YOUR_EMAIL@example.com');
```

5. Sign out and sign back in. Open the shield icon in the navbar.

## Manage courses
- Create course folders from the Course folders tab.
- Create batches from the Batches tab and select their parent folder.
- Add subjects, lectures, video URLs, PDFs and notes using the dashboard form fields. No manual JSON editing is required.
- Use Copy to clone a batch and its catalogue entries.
- Use Telegram Import to import media posts from a Telegram group into a selected batch.
- Assign students to batches from Batch access.

## Telegram backend
Follow `TELEGRAM_RENDER_SETUP.md` and `DEPLOY_RENDER_FROM_ZERO.md`. Telegram session credentials must only be stored as Render environment variables. Never place them in frontend variables or GitHub.

## Media and access
Supabase stores catalogue metadata and Telegram message references, not the media files. The backend checks the signed-in user's active profile and batch access before issuing a short-lived media URL. Keep the Telegram account session private.

## Important
The free Render web service may sleep after inactivity and has limited resources and bandwidth. This is a development/testing deployment, not a guarantee of uninterrupted large-file streaming.

# LEO Email OTP Authentication Setup

This project uses Supabase Auth with email + password and a six-digit signup email OTP. The existing course pages are shown only after a Supabase session exists.

## 1. Install dependency

From the project folder in VS Code terminal:

```bash
npm install
```

This installs `@supabase/supabase-js` and updates `package-lock.json`. Do not copy `node_modules` into GitHub or Vercel.

## 2. Create a Supabase project

1. Open https://supabase.com/dashboard and create a project on the Free plan.
2. Choose a region close to your users (India region if available).
3. Save the database password securely. It is not used in frontend code.
4. In Project Settings > API (or API Keys), copy the Project URL and the publishable key (older projects may call it the `anon` key).
5. In the project folder, copy `.env.example` to `.env.local` and fill in:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
```

Never put a `service_role` key or secret key in a VITE_ variable, frontend code, GitHub, or a screenshot.

## 3. Install the complete LEO database schema

Open Supabase Dashboard > SQL Editor > New query. Paste all of `supabase/leo_complete_setup.sql` and click Run. This installs profiles, the batch catalogue, student batch permissions, admin audit logs, RLS policies and the profile-creation trigger. It is designed to be safe to rerun. Do not run the deprecated `supabase/profiles.sql` after it.

## 4. Configure Auth

In Authentication > Sign In / Providers (wording may vary):
- Enable Email provider.
- Keep email confirmations enabled.
- Keep password sign-in enabled.
- Set a suitable minimum password length (the UI requires at least 8 characters).

In Authentication > URL Configuration:
- For local development, set Site URL to `http://localhost:5173`.
- Add `http://localhost:5173/**` to Redirect URLs.
- Before production, set Site URL to your deployed website URL and add that exact URL plus any required callback paths to Redirect URLs.

## 5. Configure six-digit OTP email

The app uses `signUp()` then `verifyOtp({ email, token, type: 'signup' })`. Supabase's Confirm Signup email template must contain `{{ .Token }}` for the code-based flow. In Authentication > Email Templates > Confirm signup, use a subject such as `Your LEO verification code` and an HTML body such as:

```html
<h2>Verify your LEO account</h2>
<p>Your verification code is:</p>
<h1>{{ .Token }}</h1>
<p>If you did not request this code, you can ignore this email.</p>
```

If the free project's default email service does not allow template edits, you must configure a custom SMTP provider to use a custom template.

Important: Supabase's built-in SMTP is for testing only. It currently sends only to addresses on the Supabase organisation team and is limited to 2 emails/hour. For public signup, configure a custom SMTP provider in Authentication > SMTP Settings. A provider may offer a free allowance, but domain verification, sending limits, and provider terms vary. Therefore ₹0 email delivery is not guaranteed indefinitely.

## 6. Promote your first admin and configure management

Follow `ADMIN_SETUP.md`. After you create and verify your own LEO account, run the one-line admin promotion UPDATE shown there using your exact signup email. Then sign out and sign back in. Open the shield icon in the navbar. Create a Course Folder, add batches from the Batches tab, and assign each student their permitted batches in Batch access. The live catalogue is stored in Supabase; you no longer need to sync `src/data/coursesData.ts`.

## 7. Run locally

```bash
npm run dev
```

Open the URL Vite prints, normally http://localhost:5173. Test with an email address you control. Check Inbox and Spam. Do not turn off email confirmation for a public launch.

## 8. Deploy

1. Commit and push the code to GitHub.
2. In Vercel, import the repository.
3. Add these Environment Variables in Vercel Project Settings > Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Redeploy after adding variables.
5. Add your final Vercel/custom domain to Supabase Authentication > URL Configuration (Site URL and Redirect URLs).

The `.env.local` file is ignored by Git and should never be uploaded.

## What the code changes

- `src/lib/supabase.ts`: Supabase client.
- `src/context/AuthContext.tsx`: restores and tracks the signed-in session.
- `src/pages/AuthPage.tsx`: signup, OTP, login, forgot password, reset password UI.
- `src/App.tsx`: blocks the existing app unless a valid session exists.
- `src/main.tsx`: wraps the app in AuthProvider.
- `supabase/leo_complete_setup.sql`: idempotent complete schema, RLS and automatic profile trigger.
- `src/pages/AdminPage.tsx`: student, batch, permission and suspension management.
- `ADMIN_SETUP.md`: first-admin promotion and database rerun instructions.

## Notes

- This is email OTP verification after email+password signup, not passwordless login.
- Supabase stores and verifies passwords; this project never stores plaintext passwords.
- The profile table's role and is_active fields are not editable by the browser. Grant admin status only through a trusted Supabase dashboard/server-side process.
- For actual production, add CAPTCHA (Supabase Auth supports CAPTCHA), monitor email quotas, and review RLS policies before storing sensitive student data.

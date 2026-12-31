# Switching on Oddly ID

Oddly ID is built and in the site, but it stays off until it has a Supabase project to talk to. While it's off, every page behaves exactly like before: saves stay in the browser, oOS keeps its pretend Oddly Account, and the account page says Oddly ID isn't switched on yet.

These are the steps to switch it on. They take about 20 minutes.

## 1. Make the Supabase project

1. Sign in at supabase.com and make a new project (the Free plan is fine to start).
2. Pick a region near most visitors (West US for California).
3. Wait for it to finish setting up.

## 2. Make the tables

1. Open **SQL Editor → New query**.
2. Paste all of [`schema.sql`](schema.sql) and press **Run**.

This makes two tables, `profiles` and `saves`, turns on row-level security so each person can only read and change their own rows, and adds the `delete_my_account` function the account page uses. It is safe to run again later.

## 3. Sign-in settings

In **Authentication**:

- **URL Configuration → Site URL:** `https://www.oddly-inc.com`
- **URL Configuration → Redirect URLs:** add
  - `https://www.oddly-inc.com/**`
  - `https://oddly-inc.com/**`
  - `https://war.oddly-inc.com/**`
- **Sign In / Providers → Email:** on. Keep "Confirm email" on.
- **Emails → Templates:** in both **Magic Link** and **Confirm signup**, add the code so people can type it instead of tapping the link (this matters for oVision in a headset and for oOS). For example:

  ```
  <h2>Your Oddly ID code</h2>
  <p>Type this code on oddly-inc.com:</p>
  <p style="font-size:28px;letter-spacing:6px"><b>{{ .Token }}</b></p>
  <p>Or <a href="{{ .ConfirmationURL }}">tap here to sign in</a> on this device.</p>
  <p>Certification: Pending.</p>
  ```

### Email delivery (needed before anyone else can sign in)

Supabase's built-in email only sends to people on the Supabase project's team, and only 2 emails an hour. To send codes to visitors, connect a mail service under **Authentication → Emails → SMTP Settings**. Any SMTP service works (for example your Zoho Mail mailbox, Resend or Brevo). Use a no-reply style sender address on oddly-inc.com.

### Google sign-in (optional)

1. In Google Cloud Console, make an OAuth client (Web application).
2. Add the callback URL that Supabase shows on **Authentication → Sign In / Providers → Google** to the client's authorized redirect URIs.
3. Paste the client ID and secret into that Supabase page and switch Google on.

If you skip Google, set `google: false` in `oddly-account.js` so the button doesn't show.

## 4. Paste the keys into the site

1. Open **Project Settings → API** (or **Data API**).
2. Copy the **Project URL** and the **publishable** key (older projects call it the `anon` `public` key).
3. In `oddly-account.js`, fill in `CONFIG`:

   ```js
   const CONFIG = {
     url: 'https://YOUR-PROJECT.supabase.co',
     key: 'sb_publishable_...',
     google: true,
   };
   ```

The publishable key is meant to be in public web pages. Row-level security is what protects people's data. **Never** paste the `service_role` or secret key into the site.

Deploy, then open `https://www.oddly-inc.com/account.html` and sign in.

## The newsletter and Notifications

`schema.sql` also makes `newsletter_issues`, `notifications` and `notification_reads`. Only people signed in with an Oddly ID can read an issue or a notification, only once its `publish_at` time has passed, and nobody can write either from the website. An issue is added in the Supabase SQL editor (or by whoever runs the database), never in this repo, which is public. Adding one makes its notification by itself.

## Good to know

- **Free plan:** 50,000 monthly active users, a 500 MB database, and the project pauses after a week with no activity (opening it in the Supabase dashboard wakes it). Pro starts at $25 a month.
- **What syncs:** see `APPS` and `NEVER` at the top of `oddly-account.js`. Passwords, passcodes, screen locks, API keys, oVision's friend photos and headset setup never leave the device.
- **Size limits:** one app's saves can be up to about 480 KB in the cloud; a single save over 200 KB stays on the device.
- **Adding an app:** add it to `APPS` in `oddly-account.js`, add its name to `saves_app_check` in `schema.sql` (and run that part again), and put `<script src="/oddly-account.js" data-app="its-name"></script>` in its page's `<head>`.

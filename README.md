# Health In Reach

A climate health toolkit website: public pages anyone can browse, and a private dashboard where your team adds and manages resources. The database, sign-in and file storage all run on Supabase.

## What is in this folder

| File or folder | What it is |
| --- | --- |
| `index.html` | The page shell. |
| `config.js` | The only file you must edit: your two Supabase values. |
| `css/styles.css` | All styling. |
| `js/app.js` | Starts the site and decides which page to show. |
| `js/public.js` | The pages visitors see. |
| `js/admin.js` | The team dashboard. Only downloaded when someone opens it. |
| `js/api.js` | Every request to Supabase goes through here. |
| `js/i18n.js` | The words on the public pages, per language. |
| `js/util.js` | Small shared helpers. |
| `supabase/migrations/` | The database, as four numbered SQL files. |
| `supabase/setup-all.sql` | The same four files joined into one, for pasting. |
| `vercel.json`, `_headers` | Security headers, for Vercel and for Netlify or Cloudflare Pages. |

There is no build step. The folder is the website.

## Setup

### 1. Create the Supabase project
Create a new project at supabase.com. Use a fresh project: if you ran the earlier single-file setup in this project, run this first in the SQL Editor to clear the old tables:

```sql
drop table if exists public.feedback, public.tool_requests, public.kits,
  public.site_content, public.site_draft, public.admins cascade;
drop function if exists public.is_admin();
```

### 2. Create the database
Open `supabase/setup-all.sql`. On the last line, change `your-email@gmail.com` to the Google account you will sign in with, in lowercase. In Supabase, open SQL Editor, start a new query, paste the whole file, and run it. It is safe to run again.

If you use the Supabase CLI instead, `supabase db push` applies the files in `supabase/migrations/` in order.

### 3. Add your two values to `config.js`
In Supabase, open Project Settings, then API Keys. Copy the project URL and the publishable key (older projects call it the anon key) into `config.js`.

### 4. Put the site online (GitHub and Vercel)
1. Create a free account at github.com. Choose New repository, name it `health-in-reach`, and create it.
2. On the new repository's page choose "uploading an existing file". Open this folder on your computer, select everything inside it, and drag it onto the page. Choose Commit changes.
3. Create a free account at vercel.com by signing in with GitHub. Choose Add New, then Project, and import `health-in-reach`.
4. Leave every setting as it is (there is no build step) and choose Deploy. Vercel gives you an address ending in `.vercel.app`. Note it.

From then on, every change you commit to GitHub goes live on Vercel within about a minute.

If you use Claude Code, you can instead open this folder in it and say: "Help me push this to GitHub and deploy it on Vercel."

`config.js` is safe to put on GitHub: both values in it are public by design. `vercel.json` sets the site's security headers.

### 5. Turn on Google sign-in
1. In Supabase, open Authentication, then Sign In / Providers, then Google. Copy the Callback URL shown there.
2. In Google Cloud Console, create a project and open Google Auth Platform. Fill in Branding (app name and your email) and set Audience to External.
3. Under Clients, create a client of type Web application.
4. Under Authorized JavaScript origins, add your site's address. Under Authorized redirect URIs, paste the Supabase Callback URL. Create the client and copy the Client ID and Client Secret.
5. Back in Supabase on the Google provider page, turn it on, paste the Client ID and Client Secret, and save.
6. In Supabase, open Authentication, then URL Configuration. Set Site URL to your site's address and add the same address under Redirect URLs.
7. On the Sign In / Providers page, turn off the Email provider, so Google is the only way in.

### 6. Sign in
Open your site, choose "Team sign in" at the bottom of any page, and sign in with Google. The dashboard appears for emails on the team list.

### Already set up before December 2026?
If you ran the setup before, open `supabase/migrations/20261201000005_requests_fixes_projects.sql`, paste it into the SQL Editor and run it once. Then upload the new folder to your host. Running the whole of `setup-all.sql` again also works.

### 7. Your own address (optional)
1. Ask whoever runs the domain for a hostname pointed at your Vercel site. For a stanford.edu address, file a HelpSU request with University IT and give them the hostname you want and your Vercel address.
2. In Vercel, open the project, then Settings, then Domains, and add the hostname. Vercel shows the DNS record it expects; pass that to IT if they ask.
3. Add the new address in the two places that list your site's address: Google (Authorized JavaScript origins) and Supabase (Authentication, URL Configuration: Site URL and Redirect URLs). Sign-in fails on the new address until you do.

## Environment variables and secrets

This site has no server of its own, so there are no environment variables to set on the host. The two values in `config.js` are designed to be public: the database rules, not secrecy, are what protect your data.

The privileged credentials stay on Supabase's servers and never appear in this folder:

- The Google Client Secret lives in the Supabase Google provider settings.
- The Supabase secret key (older name: service_role key) is not used by this site at all. Never paste it into `config.js`.

If you later move to a framework with a build step, the same two values become `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` environment variables.

## How access works

- Visitors browse published resources without logging in. There are no visitor accounts.
- Team members sign in with Google. A person gets the dashboard only if their email is on the team list (Dashboard, Team).
- Editors create, edit, preview, publish and archive resources, and moderate feedback.
- Admins can also delete resources and manage categories, languages, the site text and the team list.
- These rules are enforced in the database with Row Level Security (`supabase/migrations/…0002_security.sql`). The dashboard's code being public does not weaken them.

## Resources

Each resource is one of: web article, PDF, image, video (uploaded or linked), link, or guide. A guide is an ordered set of other resources: open a resource and choose the guide under "Part of a guide".

Every save creates a new version. The editor shows the version history and can restore an older version. A note in "What changed and why" on a published version is shown publicly on the resource.

Uploads are limited to PDF, PNG, JPG, WebP, GIF, MP4 and WebM, up to 50 MB each. Supabase Storage enforces the same limits, so they cannot be bypassed. Uploaded files are reachable by anyone who has their link, including files attached to drafts.

## Feedback and spam protection

Feedback and tool requests go through one database function, which drops or limits spam:

- a hidden field that people never see but bots fill in
- forms sent faster than a person could fill them in
- messages containing more than two links
- more than 5 submissions an hour from one connection, or 120 an hour site-wide

Anything that gets through can be marked as spam or deleted in the dashboard.

## What visitors can send you

All four go to Dashboard, Feedback, and none needs a login or a name.

- **Request a tool**: what they need, the topic, the kind of tool, and their town, city or ZIP code. The dashboard groups requests by place, so you can see what is being asked for where.
- **Report a problem** on any resource: out of date, incorrect, hard to understand, broken link, translation problem, or doesn't fit their area.
- **Did you try this?** on any resource: worked, partly worked, didn't work.
- **Tell us about your project**: from the guides pages.

## Project guides

A guide is an ordered set of resources. Visitors tick steps off as they go (kept on their device), move between steps with Next and Previous, and are invited to report their project at the end. Dashboard, Resources offers a seven-step starter guide as drafts when you have no guide yet. Rewrite it before publishing.

## Adding to the site later

- A category, region, audience, resource type, tag or content language: Dashboard, Categories. No code.
- The words of the public pages in a new language: copy the `en` block in `js/i18n.js`, change the code, and translate the right-hand side. Missing entries fall back to English.
- A new feature: add a table in a new migration file, a function in `js/api.js`, and a view in `js/public.js` or `js/admin.js`.

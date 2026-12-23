# Sandiq

A single-owner personal file archive. Cloudflare Workers serves the UI. Supabase Auth handles email and password sign-in, Postgres stores the versioned archive index, and a private Supabase Storage bucket holds the files. No R2, Access policy, or privileged API key is required.

## Set up a new Supabase project

1. Use a dedicated project. In Authentication, disable public sign-ups. Create the owner in Users with email and password, mark that email confirmed, and copy the user UUID.
2. Open [supabase/setup.sql](supabase/setup.sql) in the SQL Editor. In the editor only, replace REPLACE_WITH_OWNER_UID with that UUID and run the script once. It creates the archive, private sandiq bucket, and row-level policies. Do not run this in a shared project with existing Storage policies.
3. Copy the project URL and **publishable** key from Connect or Settings. Never enter a secret or service-role key. Test the owner login, upload a test file, download it and sign out. Do not rely on this as your only backup.

## Cloudflare Workers Builds

Import SoleSergeant/ozodjonov under Workers & Pages, using the sandiq directory, branch main, Worker name sandiq, Node 22.16+ and npm. Build with `npm run build`. Deploy with `npx wrangler deploy --config dist/server/wrangler.json`. Under Settings → Build, keep automatic builds on for main, so a merge goes live by itself, and Preview builds off: this project has no preview settings, so they fail.

If sign-in says the archive can't be reached, check whether the Supabase project is paused and restore it there. The free plan pauses unused projects.

The two Supabase settings live in `wrangler.jsonc`, so a first deployment works without touching the dashboard. To use another Supabase project, change them there:

- SUPABASE_URL — https://PROJECT_REF.supabase.co with no trailing slash
- SUPABASE_PUBLISHABLE_KEY — the key beginning with sb_publishable_, never a secret key

The Worker publishes only these two browser-safe settings. Until configured, the login page reports that the archive is offline. Remove obsolete Access variables once the new login works. Add sandiq.ozodjonov.com as a custom domain under Domains & Routes. Check for a conflicting old CNAME on that subdomain only. Leave the portfolio domain unchanged.

## Security headers

`worker/headers.ts` sets a strict content policy on every page: only the app's own scripts run, and it can only talk to itself and the Supabase project in SUPABASE_URL. `public/_headers` covers the files Cloudflare serves directly. A new outside service has to be added to the policy before the browser will allow it.

## Data and limits

The new archive starts with removable samples. No legacy R2 objects are imported. Keep the old archive intact until you have downloaded and re-uploaded your files and verified them. The upload cap is 50 MiB or the project's lower limit. Transfers over 6 MiB retry in chunks within the active upload. Closing the tab ends that transfer. Preview and download URLs expire after an hour and should be treated as private. The archive index is one JSONB row with optimistic locking. Refresh after a conflicting write.

## Local checks

From this directory run `npm ci`, `npx tsc --noEmit`, `npm run build`, `npm test` and `npx wrangler deploy --config dist/server/wrangler.json --dry-run`. Tests use synthetic configuration and mocked API responses. Use a local ignored .dev.vars file for development with `npm run dev`.

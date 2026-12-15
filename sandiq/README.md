# Sandiq

Single-owner archive deployed independently from the Astro portfolio. Keep the R2 bucket private. This app does not import files from ChatGPT Sites.

## Cloudflare Workers Builds

1. In R2 create a private bucket named `sandiq-storage`. The Worker binds it as `BUCKET`.
2. In Workers & Pages import `SoleSergeant/ozodjonov` from GitHub. Use Worker name `sandiq`, production branch `main`, root directory `sandiq`, Node 22.16+ and npm. Build with `npm run build` and deploy with `npx wrangler deploy --config dist/server/wrangler.json`. Disable non-production branch deployments. The Worker denies requests until configured.
3. In Zero Trust create a self-hosted Access application for `sandiq.ozodjonov.com` on all paths. Add a single Allow policy for your exact email. Copy the application Audience (AUD) tag and the team name from the team domain.
4. In the Worker's runtime Variables and Secrets, set `ACCESS_TEAM` to just the name before .cloudflareaccess.com, `ACCESS_AUD` to the application AUD tag and `OWNER_EMAIL` to your allowed email. Deploy the updated settings. Keep these values stable, especially the owner email. Changing it transfers access to the same archive.
5. Under Worker Settings, Domains & Routes, add the custom domain `sandiq.ozodjonov.com`. Resolve any conflicting old DNS record for that subdomain only. Do not point this hostname to ChatGPT Sites. Keep workers.dev and preview URLs disabled.
6. Verify sign-in in a private browser window. Upload a test file and download it before moving real files. Production access requires Cloudflare Access and a signed, unexpired token matching your configured issuer, audience and email.

## Local development

From this directory run `npm ci`, then `npm run dev`. The local development build skips authentication and uses emulated R2. Keep the dev server private. Run `npm run build` followed by `node tests/access.mjs` for local signed-token and upload/download checks. Use `npx wrangler deploy --config dist/server/wrangler.json --dry-run` to check packaging.

Files are limited to 90 MiB each. The public demo directory contains examples only. Never commit uploaded files, secrets, or local state.

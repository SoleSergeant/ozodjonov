# Sandiq

A personal file archive with search, folders, media previews, starred files and recoverable trash. This app runs independently of the Astro site in the repository root.

## Local development

From this directory, use Node.js 22.13 or newer and run:

```sh
npm run install:ci
npm run dev
```

The development server uses local R2 storage and a shared preview identity. Keep it on a trusted local machine. The files under public/demo are synthetic examples.

## Deployment

Run `npm run build` to build the Vinext Worker. The hosting manifest contains the BUCKET binding only. Configure your own private site ID before deploying with Sites. Production requires a trusted hosting gateway that supplies the authenticated user ID and prevents clients from forging the oai-authenticated-user-id header. Do not expose the Worker directly. Uploads and metadata live in R2, outside Git. The current upload cap is 90 MiB per file.

Pushing this directory does not update the hosted app.

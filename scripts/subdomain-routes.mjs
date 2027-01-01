// Runs after `astro build`. Adds host-based rules to Vercel's routing config so
// blog., movie. and cv.ozodjonov.com show their sections, and the old
// www.ozodjonov.com/blog, /movies, /collections links redirect there.
import { readFile, writeFile } from 'node:fs/promises';

const CONFIG = new URL('../.vercel/output/config.json', import.meta.url);
const host = (value) => [{ type: 'host', value }];

// Paths that every address must serve as-is: built assets, files in public/ (logo,
// favicon, uploaded images: anything ending in a file extension), admin, and server routes.
const shared = '_astro/|_image|_server-islands/|images/|keystatic|api/|[^/]+\\.[a-z0-9]+$';

// Security headers for every response on every address.
const securityHeaders = {
  route: {
    src: '^/(.*)$',
    headers: {
      'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
    continue: true,
  },
};
// No page may use the camera, microphone or location, except that the calculator listens when asked to.
const calc = '/calc(?:/|/index\\.html)?$';
const permissions = [
  { src: `^(?!${calc})/.*$`, headers: { 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()' }, continue: true },
  { src: `^${calc}`, headers: { 'Permissions-Policy': 'camera=(), microphone=(self), geolocation=(), payment=()' }, continue: true },
];
const privateApp = '/app(?:/.*)?$';
// Only the rules that can't break anything: no framing by other sites, no <base>/<object>
// tricks, forms post back to this site, and any stray http:// asset is upgraded.
const contentPolicy = {
  src: `^(?!${privateApp})/.*$`,
  headers: { 'Content-Security-Policy': "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self' https://github.com; upgrade-insecure-requests" },
  continue: true,
};
// The private app (/app) runs only its own scripts and talks only to this site, so nothing
// injected could send the owner's entries anywhere. 'wasm-unsafe-eval' is for reading screenshots.
const appPolicy = {
  src: `^${privateApp}`,
  headers: {
    'Content-Security-Policy': "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https:; connect-src 'self'; frame-src 'self'; manifest-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'; upgrade-insecure-requests",
    'Cache-Control': 'no-cache',
    'X-Robots-Tag': 'noindex, nofollow',
  },
  continue: true,
};

// The admin is for www only, and never belongs in search results.
const adminRoutes = [
  { src: '^/(keystatic|api/keystatic)(?:/.*)?$', headers: { 'X-Robots-Tag': 'noindex, nofollow' }, continue: true },
  ...['blog.ozodjonov.com', 'movie.ozodjonov.com', 'cv.ozodjonov.com'].map((h) => ({
    src: '^/keystatic(/.*)?$', has: host(h), status: 308, headers: { Location: 'https://www.ozodjonov.com/keystatic$1' },
  })),
  // The private app keeps its data per address, so it lives on www only.
  ...['blog.ozodjonov.com', 'movie.ozodjonov.com', 'cv.ozodjonov.com', 'ozodjonov.com'].map((h) => ({
    src: '^/app/?$', has: host(h), status: 308, headers: { Location: 'https://www.ozodjonov.com/app' },
  })),
  // The old password pages moved into Keystatic's inboxes.
  ...['www.ozodjonov.com', 'ozodjonov.com'].flatMap((h) => [
    { src: '^/suggestions/?$', has: host(h), status: 307, headers: { Location: 'https://www.ozodjonov.com/keystatic/branch/main/singleton/suggestionInbox' } },
    { src: '^/guestbook/admin/?$', has: host(h), status: 307, headers: { Location: 'https://www.ozodjonov.com/keystatic/branch/main/singleton/guestbookInbox' } },
  ]),
];

// Each subdomain only serves its own section; another section's path goes to its real address
// (so e.g. cv.ozodjonov.com/blog/purpose isn't a second copy of the post).
// Never add a redirect for a host's OWN section (e.g. /blog/* on blog.): Vercel checks these
// rules again after the rewrites below, which turn blog.ozodjonov.com/x into /blog/x, so such a
// redirect would send every page back to itself.
const go = (h, src, location) => ({ src, has: host(h), status: 308, headers: { Location: location } });
const crossLinks = [
  ...['movie.ozodjonov.com', 'cv.ozodjonov.com'].map((h) => go(h, '^/blog(?:/(.*))?$', 'https://blog.ozodjonov.com/$1')),
  go('cv.ozodjonov.com', '^/movies(?:/(.*))?$', 'https://movie.ozodjonov.com/$1'),
  go('cv.ozodjonov.com', '^/collections(/.*)?$', 'https://movie.ozodjonov.com/collections$1'),
  go('movie.ozodjonov.com', '^/cv/?$', 'https://cv.ozodjonov.com/'),
];

// Guard: fail the build if a redirect could match a path that a rewrite on the same host produces.
const rewriteTargets = {
  'blog.ozodjonov.com': ['/blog/', '/blog/some-post'],
  'movie.ozodjonov.com': ['/movies/', '/movies/actors/someone', '/movies/suggest/'],
  'cv.ozodjonov.com': ['/cv/'],
};
for (const r of [...crossLinks]) {
  const h = r.has[0].value;
  for (const target of rewriteTargets[h] ?? []) {
    if (new RegExp(r.src).test(target)) throw new Error(`[subdomains] Redirect ${r.src} on ${h} would loop on ${target}`);
  }
}

const routes = [
  // Temporary pause. Remove these two rules to reopen the flower page and submissions.
  { src: "^/maintenance(?:/.*|[.]html)?$", status: 503, headers: { "Cache-Control": "no-store" } },
  { src: "^/api/flower-photos/?$", methods: ["POST"], status: 503, headers: { "Cache-Control": "no-store" } },
  ...adminRoutes,
  // Old links on the main domain move to the subdomains.
  ...['www.ozodjonov.com', 'ozodjonov.com'].flatMap((h) => [
    { src: '^/blog(?:/(.*))?$', has: host(h), status: 308, headers: { Location: 'https://blog.ozodjonov.com/$1' } },
    { src: '^/movies(?:/(.*))?$', has: host(h), status: 308, headers: { Location: 'https://movie.ozodjonov.com/$1' } },
    { src: '^/collections(/.*)?$', has: host(h), status: 308, headers: { Location: 'https://movie.ozodjonov.com/collections$1' } },
    { src: '^/cv/?$', has: host(h), status: 308, headers: { Location: 'https://cv.ozodjonov.com/' } },
  ]),
  ...crossLinks,

  // blog.ozodjonov.com/<post>  ->  /blog/<post>
  { src: `^/(?!${shared}|blog(?:/|$))(.*)$`, has: host('blog.ozodjonov.com'), dest: '/blog/$1', continue: true },

  // movie.ozodjonov.com/  ->  /movies,  /actors/<name>  ->  /movies/actors/<name>,  /suggest  ->  /movies/suggest
  { src: '^/$', has: host('movie.ozodjonov.com'), dest: '/movies/', continue: true },
  { src: '^/actors/(.*)$', has: host('movie.ozodjonov.com'), dest: '/movies/actors/$1', continue: true },
  { src: '^/suggest/?$', has: host('movie.ozodjonov.com'), dest: '/movies/suggest/', continue: true },

  // cv.ozodjonov.com/  ->  /cv
  { src: '^/$', has: host('cv.ozodjonov.com'), dest: '/cv/', continue: true },
];

const config = JSON.parse(await readFile(CONFIG, 'utf8'));
const fsIndex = config.routes.findIndex((r) => r.handle === 'filesystem');
config.routes.splice(fsIndex, 0, ...routes);
// Headers go first, so every response gets them, including redirects and Astro's own routes.
config.routes.unshift(securityHeaders.route, ...permissions, contentPolicy, appPolicy);
await writeFile(CONFIG, JSON.stringify(config, null, 2));
console.log(`[subdomains] Added ${routes.length} host routes and security headers to Vercel config.`);

import assert from "node:assert/strict";
import { createTestHarness } from "wrangler";

// Runs the built Worker, so `npm run build` comes first.
const url = "https://example.supabase.co";
for (const key of ["", "sb_secret_example", "sb_publishable_example"]) {
  const server = createTestHarness({
    workers: [
      {
        configPath: "dist/server/wrangler.json",
        vars: { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key },
      },
    ],
  });
  try {
    await server.listen();
    const response = await server.fetch("/api/files");
    const body = await response.json();
    if (key.startsWith("sb_publishable_")) {
      assert.equal(response.status, 200);
      assert.deepEqual(body, { url, key });
    } else {
      assert.equal(response.status, 503);
      assert.equal(body.key, undefined);
    }
    const page = await server.fetch("/");
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Open your archive/);

    const policy = page.headers.get("Content-Security-Policy");
    const nonce = /script-src 'self' 'nonce-([^']+)';/.exec(policy)[1];
    const scripts = html.match(/<script[^>]*>/g);
    assert.ok(scripts.length);
    assert.ok(scripts.every((tag) => tag.includes(`nonce="${nonce}"`)));
    assert.equal(policy.includes(url), key.startsWith("sb_publishable_"));
    assert.match(policy, /frame-ancestors 'none'/);
    assert.equal(page.headers.get("X-Frame-Options"), "DENY");
    assert.equal(page.headers.get("Cache-Control"), "no-store");
    const again = await server.fetch("/");
    await again.text();
    assert.ok(!again.headers.get("Content-Security-Policy").includes(nonce));

    const checked = [response, page, await server.fetch("/missing")];
    const sample = await server.fetch("/demo/guide.pdf");
    assert.equal(sample.headers.get("X-Frame-Options"), "SAMEORIGIN");
    for (const r of [...checked, sample]) {
      assert.equal(r.headers.get("X-Content-Type-Options"), "nosniff");
      assert.equal(r.headers.get("Referrer-Policy"), "no-referrer");
      assert.ok(r.headers.get("Content-Security-Policy"));
    }
    const asset = /\/_next\/static\/[^"]+\.js/.exec(html)[0];
    assert.match(
      (await server.fetch(asset)).headers.get("Cache-Control"),
      /immutable/,
    );
  } finally {
    await server.close();
  }
}
console.log("Login, browser configuration and security header checks passed");

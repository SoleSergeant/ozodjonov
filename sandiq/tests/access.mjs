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
    assert.match(await page.text(), /Open your archive/);
  } finally {
    await server.close();
  }
}
console.log("Login and browser configuration checks passed");

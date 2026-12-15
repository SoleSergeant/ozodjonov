import { readdirSync } from "node:fs";
import { Miniflare } from "miniflare";
import assert from "node:assert/strict";
import { resolve } from "node:path";

const root = resolve("dist/server");
const modules = [
  "index.js",
  ...readdirSync(root, { recursive: true }).filter(
    (p) => p.endsWith(".js") && p !== "index.js",
  ),
].map((p) => ({ type: "ESModule", path: resolve(root, p) }));
const url = "https://example.supabase.co";
for (const key of ["", "sb_secret_example", "sb_publishable_example"]) {
  const mf = new Miniflare({
    modulesRoot: root,
    modules,
    compatibilityDate: "2026-05-15",
    compatibilityFlags: ["nodejs_compat"],
    bindings: { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key },
  });
  try {
    const response = await mf.dispatchFetch("https://example.org/api/files");
    const body = await response.json();
    if (key.startsWith("sb_publishable_")) {
      assert.equal(response.status, 200);
      assert.deepEqual(body, { url, key });
    } else {
      assert.equal(response.status, 503);
      assert.equal(body.key, undefined);
    }
    const page = await mf.dispatchFetch("https://example.org/");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Open your archive/);
  } finally {
    await mf.dispose();
  }
}
console.log("Login and browser configuration checks passed");

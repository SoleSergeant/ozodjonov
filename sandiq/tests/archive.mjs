import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { createClient } from "@supabase/supabase-js";
const source = readFileSync("lib/archive.ts", "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
}).outputText;
const lib = {};
new Function("exports", "require", code)(lib, () =>
  JSON.parse(readFileSync("app/defaults.json", "utf8")),
);
const uid = crypto.randomUUID(),
  objects = new Map();
let row = { revision: 0, contents: null };
const response = (v) => Response.json(v);
const mock = async (input, init) => {
  const req = new Request(input, init),
    url = new URL(req.url),
    path = url.pathname;
  if (path === "/rest/v1/sandiq_archive") {
    assert.equal(url.searchParams.get("owner_id"), "eq." + uid);
    if (req.method === "PATCH") {
      if (url.searchParams.get("revision") !== "eq." + row.revision)
        return response([]);
      row = await req.json();
    }
    return response([row]);
  }
  if (path === "/storage/v1/object/sandiq" && req.method === "DELETE") {
    for (const prefix of (await req.json()).prefixes) objects.delete(prefix);
    return response([]);
  }
  if (path.startsWith("/storage/v1/object/sandiq/") && req.method === "POST") {
    const key = path.slice("/storage/v1/object/sandiq/".length);
    assert.ok(key.startsWith(uid + "/"));
    objects.set(key, await (await req.formData()).get("").text());
    return response({ Key: key });
  }
  throw Error(req.method + " " + path);
};
const config = {
  url: "https://example.supabase.co",
  key: "sb_publishable_example",
};
const db = createClient(config.url, config.key, {
  global: { fetch: mock },
  auth: { persistSession: false, autoRefreshToken: false },
});
const a = new lib.Archive(db, uid, config);
await a.read();
await a.change("clearDemo", {});
await a.change("folder", { name: "Projects" });
const file = new File(["test content"], "test.txt", { type: "text/plain" });
const {
  files: [{ id }],
} = await a.change("add", { name: file.name, folder: "Projects" }, file);
assert.equal(objects.get(uid + "/" + id), "test content");
await a.change("rename", { id, name: "updated.txt" });
await a.change("star", { id });
await a.change("trash", { id });
await a.change("trash", { id });
assert.equal((await a.read()).files[0].name, "updated.txt");
await a.change("trash", { id });
await a.change("delete", { id });
assert.equal(objects.size, 0);
row.revision++;
await assert.rejects(
  a.change("folder", { name: "Conflict" }),
  /changed elsewhere/,
);
console.log("Archive and mock Supabase API checks passed");

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { pathToFileURL } from "node:url";

// Run the project's TypeScript directly without adding a test dependency.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return nextResolve("next/dist/compiled/server-only/empty.js", context);
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(pathToFileURL(`${process.cwd()}/${specifier.slice(2)}.ts`).href, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && url.endsWith(".ts")) {
      return {
        format: "module",
        source: stripTypeScriptTypes(readFileSync(new URL(url), "utf8")),
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const originalFetch = globalThis.fetch;
const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const url = "https://example.supabase.co";
const key = "sb_publishable_test_key";
const { GET } = await import("../app/api/health/route.ts");

test("homepage and metadata use the generic system identity", () => {
  const page = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(page, /<h1\b[^>]*>\s*Cuaderno Digital de Ocurrencias\s*<\/h1>/);
  assert.match(page, /<p\b[^>]*>\s*Área de Distribución de Agua Potable\s*<\/p>/);
  assert.match(layout, /title:\s*"Cuaderno Digital de Ocurrencias"/);
  assert.match(layout, /description:\s*"Área de Distribución de Agua Potable"/);
});

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = url;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = key;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const [name, value] of [
    ["NEXT_PUBLIC_SUPABASE_URL", originalUrl],
    ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", originalKey],
  ]) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

test("health performs a read-only authenticated request and returns only status", async () => {
  let calls = 0;
  globalThis.fetch = async (input, options) => {
    calls++;
    assert.equal(String(input), `${url}/auth/v1/health`);
    assert.equal(options.method, "GET");
    assert.deepEqual(options.headers, { apikey: key });
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({ version: "test", privateDetail: key });
  };
  const response = await GET();
  assert.equal(calls, 1);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { status: "ok", supabase: "reachable" });
});

test("missing configuration returns 503 without making a request", async () => {
  globalThis.fetch = () => assert.fail("No network request expected");
  for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]) {
    const value = process.env[name];
    delete process.env[name];
    const response = await GET();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: "error", supabase: "not_configured" });
    process.env[name] = value;
  }
});

test("invalid URLs and non-publishable keys never reach the network", async () => {
  globalThis.fetch = () => assert.fail("No network request expected");
  for (const [badUrl, badKey] of [
    ["invalid", key],
    ["http://example.supabase.co", key],
    ["https://user:password@example.supabase.co", key],
    [`${url}/?token=private`, key],
    [url, "sb_secret_not_allowed"],
    [url, "legacy_or_service_role_key"],
  ]) {
    process.env.NEXT_PUBLIC_SUPABASE_URL = badUrl;
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = badKey;
    const response = await GET();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: "error", supabase: "not_configured" });
  }
});

test("upstream rejection does not expose response bodies or credentials", async () => {
  globalThis.fetch = async () => new Response(`${url} ${key}`, { status: 401 });
  const response = await GET();
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: "error", supabase: "unreachable" });
});

test("network errors and timeouts return a sanitized 503", async () => {
  for (const error of [new Error(`${url} ${key}`), new DOMException("Timeout", "TimeoutError")]) {
    globalThis.fetch = async () => { throw error; };
    const response = await GET();
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: "error", supabase: "unreachable" });
  }
});

test("browser and server clients are lazy and do not create user sessions", async () => {
  globalThis.fetch = () => assert.fail("No network request expected");
  const { createBrowserSupabaseClient } = await import("../lib/supabase/client.ts");
  const { createServerSupabaseClient } = await import("../lib/supabase/server.ts");
  for (const client of [createBrowserSupabaseClient(), createServerSupabaseClient()]) {
    assert.deepEqual(await client.auth.getSession(), { data: { session: null }, error: null });
    assert.equal(client.auth.persistSession, false);
    assert.equal(client.auth.autoRefreshToken, false);
  }
});

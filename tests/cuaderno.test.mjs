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


const { handleGet, handlePost } = await import('../lib/cuaderno/http.ts');
const uuid = '10000000-0000-4000-8000-000000000001';
function context(role = 'operador', zonas = [uuid]) {
  const calls = [];
  return { calls, role, zonas, rpc: async (name, args) => {
    calls.push({ name, args }); return { data: { ok: true }, error: null };
  }};
}
const request = (body) => new Request('https://example.test/api/cuaderno', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

test('Start infers identity, zone and server timestamp; rejects injected fields', async () => {
  const ctx = context();
  const res = await handlePost(request({ action: 'start' }), ctx);
  assert.equal(res.status, 200);
  assert.deepEqual(ctx.calls, [{ name: 'iniciar_turno', args: {} }]);
  for (const field of ['operador', 'zona', 'fecha', 'asignacion']) {
    assert.equal((await handlePost(request({ action: 'start', [field]: uuid }), ctx)).status, 400);
  }
  assert.equal(ctx.calls.length, 1);
});

test('Register validates shared form, incident severity, optional reservoir and final state', async () => {
  const ctx = context();
  const body = { action: 'register', session: uuid, type: uuid, location: 'Sector ficticio',
    description: 'Revisión ficticia', reason: 'Rutina', severity: 'alta', state: 'finalizada', reservoir: uuid };
  assert.equal((await handlePost(request(body), ctx)).status, 200);
  assert.equal(ctx.calls[0].args.p_severidad, 'alta');
  assert.equal(ctx.calls[0].args.p_estado, 'finalizada');
  assert.equal((await handlePost(request({ ...body, severity: 'extrema' }), ctx)).status, 400);
  assert.equal((await handlePost(request({ ...body, reason: '' }), ctx)).status, 400);
  assert.equal((await handlePost(request({ ...body, state: 'cerrada' }), ctx)).status, 400);
  assert.equal(ctx.calls.length, 1);
});

test('Follow-up preserves original author; close only sends explicit selected records', async () => {
  const ctx = context();
  assert.equal((await handlePost(request({ action: 'followup', session: uuid, record: uuid,
    description: 'Acción ficticia', finalize: true }), ctx)).status, 200);
  assert.deepEqual(ctx.calls[0], { name: 'actualizar_registro', args: {
    p_sesion: uuid, p_registro: uuid, p_descripcion: 'Acción ficticia', p_finalizar: true } });
  assert.equal((await handlePost(request({ action: 'close', session: uuid }), ctx)).status, 200);
  assert.deepEqual(ctx.calls[1].args.p_finalizar, []);
  assert.equal((await handlePost(request({ action: 'close', session: uuid, finalize: [uuid, uuid] }), ctx)).status, 400);
});

test('Technician and supervisor have read access but cannot mutate', async () => {
  for (const role of ['tecnico', 'supervisor']) {
    const ctx = context(role);
    assert.equal((await handlePost(request({ action: 'start' }), ctx)).status, 403);
    assert.equal((await handleGet(new Request('https://example.test/api/cuaderno?view=reports'), ctx)).status, 200);
    assert.equal(ctx.calls.length, 1);
  }
});

test('Filters include dates, overnight hours and all operational dimensions', async () => {
  const ctx = context();
  const url = new URL('https://example.test/api/cuaderno?view=notebook&from=2026-01-01&to=2026-12-31&hourFrom=22:00&hourTo=06:00&category=incidencia&state=pendiente&severity=alta&limit=50&offset=100');
  for (const key of ['zone', 'operator', 'shift', 'type']) url.searchParams.set(key, uuid);
  assert.equal((await handleGet(new Request(url), ctx)).status, 200);
  assert.equal(ctx.calls[0].name, 'consultar_cuaderno');
  assert.equal(ctx.calls[0].args.p_filtros.hora_desde, '22:00');
  assert.equal(ctx.calls[0].args.p_limite, 50);
  assert.equal(ctx.calls[0].args.p_offset, 100);
  for (const query of ['from=2026-02-30', 'from=bad', 'hourFrom=25:00', 'limit=5000', 'unknown=1', `zone=20000000-0000-4000-8000-000000000002`]) {
    const res = await handleGet(new Request(`https://example.test/api/cuaderno?${query}`), ctx);
    assert.ok([400, 403].includes(res.status), query);
  }
  assert.equal(ctx.calls.length, 1);
});

test('SQL failures are sanitized and state conflicts differ from infrastructure errors', async () => {
  for (const [code, status] of [['42501', 403], ['23505', 409], ['22023', 400], ['08006', 503]]) {
    const ctx = context();
    ctx.rpc = async () => ({ data: null, error: { code, message: 'secret upstream details' } });
    const res = await handlePost(request({ action: 'start' }), ctx);
    assert.equal(res.status, status);
    assert.doesNotMatch(await res.text(), /secret|upstream/);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
});

const { GET, POST } = await import('../app/api/cuaderno/route.ts');
const originalFetch = globalThis.fetch;
const originalEnv = [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY];
beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_key';
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const [i, key] of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'].entries()) {
    if (originalEnv[i] === undefined) delete process.env[key]; else process.env[key] = originalEnv[i];
  }
});

test('Public endpoint rejects missing/invalid authentication before invoking RPC', async () => {
  globalThis.fetch = () => assert.fail('No request without bearer authentication');
  assert.equal((await GET(new Request('https://example.test/api/cuaderno'))).status, 401);
  for (const header of ['', 'Basic token', 'Bearer two tokens']) {
    assert.equal((await POST(new Request('https://example.test/api/cuaderno', {
      method: 'POST', headers: { authorization: header }, body: '{}' }))).status, 401);
  }
});

test('Public endpoint verifies user, active profile, role and zones with the same bearer token', async () => {
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? String(input));
    const headers = new Headers(init?.headers ?? input.headers);
    assert.equal(headers.get('authorization'), 'Bearer fictional-token');
    assert.equal(headers.get('apikey'), 'sb_publishable_test_key');
    calls.push(url.pathname);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: uuid, aud: 'authenticated', role: 'authenticated' });
    if (url.pathname === '/rest/v1/perfiles') return Response.json({ rol: 'operador', activo: true });
    if (url.pathname === '/rest/v1/zonas') return Response.json([{ id: uuid }]);
    if (url.pathname === '/rest/v1/rpc/iniciar_turno') {
      assert.deepEqual(JSON.parse(init.body), {});
      return Response.json({ sesion: { id: uuid }, pendientes: [] });
    }
    assert.fail(`Unexpected request ${url.pathname}`);
  };
  const res = await POST(new Request('https://example.test/api/cuaderno', { method: 'POST',
    headers: { authorization: 'Bearer fictional-token', 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'start' }) }));
  assert.equal(res.status, 200, await res.clone().text());
  assert.deepEqual(calls, ['/auth/v1/user','/rest/v1/perfiles','/rest/v1/zonas','/rest/v1/rpc/iniciar_turno']);
});

test('Inactive and read-only profiles cannot reach write RPC through the public endpoint', async () => {
  for (const profile of [{ rol: 'operador', activo: false }, { rol: 'tecnico', activo: true }, { rol: 'supervisor', activo: true }]) {
    globalThis.fetch = async (input) => {
      const path = new URL(String(input)).pathname;
      if (path === '/auth/v1/user') return Response.json({ id: uuid });
      if (path === '/rest/v1/perfiles') return Response.json(profile);
      if (path === '/rest/v1/zonas') return Response.json([{ id: uuid }]);
      assert.fail('Write RPC must not be reached');
    };
    const res = await POST(new Request('https://example.test/api/cuaderno', { method: 'POST',
      headers: { authorization: 'Bearer fictional-token' }, body: JSON.stringify({ action: 'start' }) }));
    assert.equal(res.status, 403);
  }
});

test('Strict input validation rejects explicit null selections, coercion and ignored report pagination', async () => {
  const ctx = context();
  assert.equal((await handlePost(request({ action: 'close', session: uuid, finalize: null }), ctx)).status, 400);
  assert.equal((await handlePost(request({ action: 'register', session: uuid, type: uuid,
    location: 'Sector', description: 'Registro', reason: 'Motivo', severity: ['alta'] }), ctx)).status, 400);
  assert.equal((await handleGet(new Request('https://example.test/api/cuaderno?view=reports&limit=10'), ctx)).status, 400);
  assert.equal(ctx.calls.length, 0);
});

// Independent verifier probes, retained as public-endpoint regressions (S2–S4).
test('Public endpoint rejects invalid selections and preserves explicit closure', async () => {
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    if (path === '/auth/v1/user') return Response.json({ id: uuid });
    if (path === '/rest/v1/perfiles') return Response.json({ rol: 'operador', activo: true });
    if (path === '/rest/v1/zonas') return Response.json([{ id: uuid }]);
    assert.equal(path, '/rest/v1/rpc/cerrar_turno');
    calls.push(JSON.parse(init.body));
    return Response.json({ ok: true });
  };
  const send = (body) => POST(new Request('https://example.test/api/cuaderno', {
    method: 'POST', headers: { authorization: 'Bearer fictional-token', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }));
  for (const body of [null, [], { action: 'start', operator: uuid },
    { action: 'close', session: uuid, finalize: [uuid, uuid.toUpperCase()] },
    { action: 'followup', session: uuid, record: uuid, description: 'Action', finalize: 'false' }]) {
    assert.equal((await send(body)).status, 400);
    assert.equal(calls.length, 0);
  }
  const response = await send({ action: 'close', session: uuid });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(calls, [{ p_sesion: uuid, p_finalizar: [] }]);
});

test('Public endpoint rejects contradictory filters before invoking RPC', async () => {
  globalThis.fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    if (path === '/auth/v1/user') return Response.json({ id: uuid });
    if (path === '/rest/v1/perfiles') return Response.json({ rol: 'operador', activo: true });
    if (path === '/rest/v1/zonas') return Response.json([{ id: uuid }]);
    assert.fail('Rejected filters must not reach RPC');
  };
  for (const query of ['view=reports&offset=0', `view=current&zone=${uuid}`, 'view=pending&state=finalizada',
    'from=2026-11-31', 'from=2026-12-03&to=2026-12-02', `zone=${uuid}&zone=${uuid}`]) {
    const response = await GET(new Request(`https://example.test/api/cuaderno?${query}`, {
      headers: { authorization: 'Bearer fictional-token' },
    }));
    assert.equal(response.status, 400, query);
  }
});

test('003.3: an Auth user whose profile is hidden by RLS is forbidden, not an infrastructure failure', async () => {
  globalThis.fetch = async (input) => {
    const path = new URL(String(input)).pathname;
    if (path === '/auth/v1/user') return Response.json({ id: uuid });
    if (path === '/rest/v1/perfiles') return Response.json({ code: 'PGRST116', message: 'No rows returned' }, { status: 406 });
    assert.fail('A hidden profile must not reach zone queries or RPC');
  };
  const res = await POST(new Request('https://example.test/api/cuaderno', {
    method: 'POST', headers: { authorization: 'Bearer fictional-token' }, body: JSON.stringify({ action: 'start' }),
  }));
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: 'Operation not authorized.' });
});

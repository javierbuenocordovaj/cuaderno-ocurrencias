import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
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


const { deriveShiftState } = await import('../lib/auth/types.ts');
const now = '2026-12-03T15:00:00Z';
const assignment = { id: 'a', fin: '2026-12-03T19:00:00Z' };
test('Shift display restores active, closed, missing and expired sessions without authorizing writes', () => {
  assert.equal(deriveShiftState(assignment, null, now), 'ready');
  assert.equal(deriveShiftState(assignment, { asignacion_id: 'a', salida: null, cierre_administrativo: null }, now), 'active');
  assert.equal(deriveShiftState(assignment, { asignacion_id: 'a', salida: now, cierre_administrativo: null }, now), 'closed');
  assert.equal(deriveShiftState(null, null, now), 'missing');
  assert.equal(deriveShiftState(null, { asignacion_id: 'old', salida: null, cierre_administrativo: null }, now), 'expired');
});
const { GET } = await import('../app/api/cuenta/route.ts');
test('Account context rejects unauthenticated callers and never exposes a public profile', async () => {
  const fetch = globalThis.fetch;
  globalThis.fetch = () => assert.fail('No request without authentication');
  try {
    const response = await GET(new Request('https://example.test/api/cuenta'));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  } finally { globalThis.fetch = fetch; }
});

test('Account context restores the real shift and pending records; consultation roles do not start shifts', async () => {
  const oldFetch = globalThis.fetch;
  const env = [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY];
  const id = '10000000-0000-4000-8000-000000000001';
  const shiftId = '31000000-0000-4000-8000-000000000001';
  const start = new Date(Date.now() - 3600000).toISOString(), end = new Date(Date.now() + 3600000).toISOString();
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_key';
    for (const role of ['operador', 'tecnico', 'supervisor']) {
      const session = { id, asignacion_id: id, ingreso: start, salida: null, cierre_administrativo: null };
      const record = { id, descripcion: 'Pendiente ficticio', estado: 'pendiente', sesion_id: 'anterior' };
      globalThis.fetch = async (input, init) => {
        const url = new URL(String(input));
        assert.equal(new Headers(init.headers).get('authorization'), 'Bearer fictional-token');
        if (url.pathname === '/auth/v1/user') return Response.json({ id });
        if (url.pathname === '/rest/v1/perfiles') return Response.json({ rol: role, activo: true,
          nombre_completo: 'Usuario ficticio', codigo_trabajador: 'OP-DEMO-001' });
        if (url.pathname === '/rest/v1/zonas') return Response.json([{ id, nombre: 'Zona ficticia' }]);
        assert.equal(role, 'operador', 'Consultation roles must not query an operational shift');
        if (url.pathname === '/rest/v1/turnos') return Response.json([{ id: shiftId, nombre: 'Mañana' }]);
        if (url.pathname === '/rest/v1/asignaciones_turno') {
          assert.equal(url.searchParams.get('operador_id'), `eq.${id}`);
          return Response.json([{ id, zona_id: id, turno_id: shiftId, inicio: start, fin: end }]);
        }
        if (url.pathname === '/rest/v1/sesiones_turno') return Response.json(session);
        if (url.pathname === '/rest/v1/rpc/consultar_turno') return Response.json({ sesion: session, registros: [record] });
        assert.fail('No writes or unrelated requests expected');
      };
      const response = await GET(new Request('https://example.test/api/cuenta', {
        headers: { authorization: 'Bearer fictional-token' },
      }));
      assert.equal(response.status, 200);
      const { data } = await response.json();
      assert.equal(data.profile.rol, role);
      if (role === 'operador') {
        assert.equal(data.shift_state, 'active');
        assert.equal(data.assignment.zona_nombre, 'Zona ficticia');
        assert.deepEqual(data.pending, [record]);
      } else {
        assert.equal(data.shift_state, 'not_required');
        assert.equal(data.shift_session, null);
      }
      assert.doesNotMatch(JSON.stringify(data), /fictional-token|sb_publishable|refresh_token/);
    }
  } finally {
    globalThis.fetch = oldFetch;
    for (const [index, key] of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'].entries()) {
      if (env[index] === undefined) delete process.env[key]; else process.env[key] = env[index];
    }
  }
});

// Independent verifier regression: inactive Auth accounts never retrieve private context.
test('Account endpoint rejects inactive roles before retrieving context', async () => {
  const oldFetch = globalThis.fetch;
  const keys = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  const previous = keys.map((key) => process.env[key]);
  process.env[keys[0]] = 'https://example.supabase.co';
  process.env[keys[1]] = 'sb_publishable_test_key';
  try {
    for (const role of ['operador', 'tecnico', 'supervisor']) {
      const paths = [];
      globalThis.fetch = async (input) => {
        const path = new URL(String(input)).pathname;
        paths.push(path);
        if (path === '/auth/v1/user') return Response.json({ id: '10000000-0000-4000-8000-000000000001' });
        if (path === '/rest/v1/perfiles') return Response.json({ rol: role, activo: false });
        assert.fail('Inactive profiles must not retrieve zones or context');
      };
      const response = await GET(new Request('https://example.test/api/cuenta', {
        headers: { authorization: 'Bearer fictional-token' },
      }));
      assert.equal(response.status, 403);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(paths, ['/auth/v1/user', '/rest/v1/perfiles']);
    }
  } finally {
    globalThis.fetch = oldFetch;
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key]; else process.env[key] = previous[index];
    });
  }
});

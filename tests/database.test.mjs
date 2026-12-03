import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const tables = ['perfiles', 'zonas', 'reservorios', 'turnos', 'asignaciones_turno',
  'tipos_ocurrencia', 'ocurrencias', 'anotaciones', 'confirmaciones_cierre', 'relevos_turno'];
const migration = () => {
  const files = readdirSync(new URL('../supabase/migrations/', import.meta.url))
    .filter((name) => /^\d{14}_.+\.sql$/.test(name));
  assert.ok(files.includes('20261201090000_cuaderno_ocurrencias.sql'), 'Applied initial migration retained');
  return readFileSync(new URL('../supabase/migrations/20261201090000_cuaderno_ocurrencias.sql', import.meta.url), 'utf8');
};

test('Database structure: ten tables, RLS and read-only application grants', () => {
  const sql = migration();
  assert.equal((sql.match(/create table public\./gi) ?? []).length, 10);
  for (const table of tables) {
    assert.match(sql, new RegExp(`create table public\\.${table}\\b`, 'i'));
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
    assert.match(sql, new RegExp(`create policy ${table}_lectura`, 'i'));
  }
  assert.doesNotMatch(sql, /grant\s+(insert|update|delete|all)\s+on\s+(table\s+)?public\./i);
  assert.match(sql, /foreign key \(reservorio_id, zona_id\)/i);
  assert.match(sql, /unique \(ocurrencia_id, rol_confirmante\)/i);
  assert.match(sql, /contenido jsonb not null/i);
});

test('Privileged functions explicitly isolate search_path and execution', () => {
  const sql = migration();
  const definitions = sql.match(/create function[\s\S]*?\$\$;/gi) ?? [];
  assert.ok(definitions.length >= 8);
  for (const definition of definitions) {
    assert.match(definition, /security definer[\s\S]*set search_path = ''/i);
  }
  assert.match(sql, /revoke all on function public\.confirmar_cierre\(uuid\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.confirmar_cierre\(uuid\) to authenticated/i);
  assert.match(sql, /for update/gi);
  assert.doesNotMatch(sql, /disable row level security|insert into auth\.users|service_role/i);
});

test('Demo configuration and documentation exist without real credentials', () => {
  const seed = readFileSync(new URL('../supabase/seed.sql', import.meta.url), 'utf8');
  assert.match(seed, /04:30/);
  assert.match(seed, /21:30/);
  assert.doesNotMatch(seed, /auth\.users|password|secret|service_role/i);
  for (const file of ['../docs/diseno-base-datos.md', '../docs/reporte-base-datos.md']) {
    const doc = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.match(doc, /mermaid/);
    assert.match(doc, /America\/Lima/);
  }
});

// Structural guards only: these tests do not execute PostgreSQL.
test('Active readers can resolve responsible profiles and incoming zone assignments', () => {
  const sql = migration();
  const policy = sql.match(/create policy perfiles_lectura[\s\S]*?;/i)?.[0];
  assert.match(policy, /using \(\(select cuaderno_privado\.rol_actual\(\)\) is not null\)/i);
  assert.match(sql, /create function cuaderno_privado\.zonas_operador_vigentes\(\)/i);
  assert.match(sql, /zona_id in \(select cuaderno_privado\.zonas_operador_vigentes\(\)\)/i);
  assert.match(sql, /revoke all on function cuaderno_privado\.zonas_operador_vigentes\(\) from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function cuaderno_privado\.zonas_operador_vigentes\(\) to authenticated/i);
});

test('Handover rejects skipped or ambiguous consecutive assignments', () => {
  const sql = migration();
  assert.match(sql, /select min\(a\.inicio\)/i);
  assert.match(sql, /a\.inicio > v_s\.inicio/i);
  assert.match(sql, /a\.inicio = v_e\.inicio\) <> 1/i);
  assert.match(sql, /La asignación entrante no es la consecutiva única de la zona/);
});

test('Five-minute demo uses explicit overlapping windows without security bypass', () => {
  const setup = readFileSync(new URL('../supabase/demo/configurar_cuentas.sql', import.meta.url), 'utf8');
  assert.match(setup, /v_inicio_demo timestamptz/);
  for (const offset of ['10 minutes', '5 minutes', '20 minutes', '30 minutes']) assert.ok(setup.includes(offset));
  const walkthrough = readFileSync(new URL('../supabase/demo/recorrido_cinco_minutos.sql', import.meta.url), 'utf8');
  for (const rpc of ['registrar_ocurrencia', 'registrar_anotacion', 'entregar_relevo', 'recibir_relevo', 'registrar_solucion', 'confirmar_cierre']) {
    assert.ok(walkthrough.includes(`public.${rpc}(`));
  }
  assert.match(walkthrough, /set local role authenticated/i);
  assert.doesNotMatch(setup + walkthrough, /disable row level security|session_replication_role|insert into auth\.users/i);
});

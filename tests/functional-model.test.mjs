import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Structural checks only. Business-rule proof is supabase/tests/modelo_funcional.sql.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const path = 'supabase/migrations/20261203090000_modelo_funcional.sql';

test('Incremental migration preserves evidence and aborts ambiguous conversion', () => {
  const sql = read(path);
  assert.match(sql, /create temp table conversion_0032/i);
  assert.match(sql, /Conversión incompleta/);
  assert.match(sql, /estado_anterior/);
  assert.match(sql, /tipo_anterior_id/);
  assert.match(sql, /Solución histórica sin autoría inequívoca/);
  assert.doesNotMatch(sql, /drop\s+(table|schema)|drop\s+.*cascade|disable row level security|delete from/i);
});

test('Actual sessions, prospective schedule checks and zone-scoped RLS exist', () => {
  const sql = read(path);
  for (const name of ['iniciar_turno', 'registrar_registro', 'actualizar_registro', 'cerrar_turno']) {
    assert.match(sql, new RegExp(`create function public\\.${name}\\(`, 'i'));
  }
  assert.match(sql, /create unique index sesiones_operador_abierto/i);
  assert.match(sql, /create unique index sesiones_zona_abierta/i);
  assert.match(sql, /new\.inicio < a\.fin and a\.inicio < new\.fin/);
  assert.match(sql, /America\/Lima/);
  assert.match(sql, /alter table public\.sesiones_turno enable row level security/i);
  assert.match(sql, /cuaderno_privado\.puede_leer_zona\(zona_id\)/);
  assert.match(sql, /p_finalizar uuid\[\] default '\{\}'/);
  assert.match(sql, /security_invoker = true/);
});

test('Every new privileged function has an isolated search path and no public execution', () => {
  const sql = read(path);
  for (const match of sql.matchAll(/create(?: or replace)? function ([\w.]+)\([\s\S]*?\$\$;/gi)) {
    assert.match(match[0], /set search_path = ''/);
    assert.ok(sql.includes(`revoke all on function ${match[1]}(`), match[1]);
  }
  assert.doesNotMatch(sql, /grant\s+(insert|update|delete|all)\s+on\s+(table\s+)?public\./i);
});

test('Historical load is independent, fictional, guarded, and not a five-minute bypass', () => {
  const sql = read('supabase/demo/historial_doce_meses.sql');
  assert.match(sql, /12 months/);
  assert.match(sql, /generate_series/);
  assert.match(sql, /OP-DEMO-001/);
  assert.match(sql, /sesiones_turno/);
  assert.match(sql, /Carga histórica ya existente/);
  assert.doesNotMatch(sql, /disable row level security|session_replication_role|insert into auth\.users|\b5 minutes/i);
});

test('003.3: forgotten expired sessions are administratively released without a real exit', () => {
  const sql = read(path);
  assert.match(sql, /cierre_administrativo timestamptz/);
  assert.match(sql, /where salida is null and cierre_administrativo is null/g);
  const start = sql.match(/create function public\.iniciar_turno\(\)[\s\S]*?\$\$;/i)?.[0];
  assert.match(start, /set cierre_administrativo=v_ahora/);
  assert.match(start, /a\.fin<=v_ahora/);
  assert.match(start, /s\.operador_id=auth\.uid\(\) or s\.zona_id=v_a\.zona_id/);
  assert.doesNotMatch(start, /set salida=/);
});

test('003.3: every profile read branch is gated by an active caller', () => {
  const policy = read(path).match(/alter policy perfiles_lectura[\s\S]*?;/i)?.[0];
  assert.match(policy, /using \(\s*\(select cuaderno_privado\.rol_actual\(\)\) is not null and \(/);
});

test('003.3: event-time and current states are distinct and only resolved incidents contribute to the mean', () => {
  const sql = read(path);
  assert.match(sql, /as estado_historico/);
  assert.match(sql, /as estado_actual/);
  assert.match(sql, /n\.estado_resultante,o\.estado/);
  assert.match(sql, /e\.tipo_id,e\.estado_actual,e\.severidad/);
  assert.match(sql, /avg\(resolucion_segundos\) filter\(where categoria='incidencia' and estado='finalizada'\)/);
});

test('003.3: conversion preflight never creates a temporary-to-permanent FK', () => {
  const sql = read(path);
  const conversion = sql.match(/create temp table conversion_0032[\s\S]*?on commit drop;/i)?.[0];
  assert.doesNotMatch(conversion, /references public\./i);
  assert.match(sql, /Conversión con ID de ocurrencia inexistente/);
});

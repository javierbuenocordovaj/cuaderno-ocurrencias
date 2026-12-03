-- LEGADO: esta suite corresponde SOLO a la migración inicial; para 003.2 usar modelo_funcional.sql.
-- Run as postgres ONLY on a disposable/demo project after seed and demo accounts.
-- All fixtures and effects are rolled back. Never inserts into auth.users.
-- NOT a production test: it intentionally impersonates application roles locally.
begin isolation level read committed;
create temporary table contexto (datos jsonb not null) on commit drop;
do $$
declare v_ids uuid[]; z uuid := gen_random_uuid(); z2 uuid := gen_random_uuid();
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); aj uuid := gen_random_uuid();
  posterior uuid := gen_random_uuid();
  vencida uuid := gen_random_uuid(); futura uuid := gen_random_uuid();
  r uuid := gen_random_uuid(); r2 uuid := gen_random_uuid();
  t uuid; tipo uuid; v_ahora timestamptz := clock_timestamp(); v_i integer;
begin
  select array_agg(u.id order by x.orden) into v_ids
  from (values (1, 'operador.manana@example.com'), (2, 'operador.tarde@example.com'),
    (3, 'tecnico@example.com'), (4, 'supervisor@example.com')) x(orden, email)
  join auth.users u on lower(u.email) = x.email;
  if coalesce(cardinality(v_ids), 0) <> 4 then raise exception 'Crear primero las cuatro cuentas de demostración'; end if;
  for v_i in 1..4 loop
    if not exists (select 1 from public.perfiles where id = v_ids[v_i] and activo
      and rol = case when v_i < 3 then 'operador' when v_i = 3 then 'tecnico' else 'supervisor' end) then
      raise exception 'Perfiles de demostración incompatibles'; end if;
  end loop;
  select id into strict t from public.turnos where nombre = 'Mañana';
  select id into strict tipo from public.tipos_ocurrencia where nombre = 'Fuga de agua';
  insert into public.zonas(id, nombre) values (z, 'Prueba ' || z), (z2, 'Prueba ' || z2);
  insert into public.reservorios(id, zona_id, nombre) values (r, z, 'Prueba A'), (r2, z2, 'Prueba B');
  insert into public.asignaciones_turno(id, operador_id, zona_id, turno_id, inicio, fin) values
    (a, v_ids[1], z, t, v_ahora - interval '2 hours', v_ahora + interval '2 hours'),
    (aj, v_ids[2], z2, t, v_ahora - interval '2 hours', v_ahora + interval '2 hours'),
    (vencida, v_ids[1], z, t, v_ahora - interval '2 days', v_ahora - interval '1 day'),
    (futura, v_ids[1], z, t, v_ahora + interval '1 day', v_ahora + interval '2 days');
  insert into public.asignaciones_turno(id, operador_id, zona_id, turno_id, inicio, fin)
    select b, v_ids[2], z, id, v_ahora - interval '1 hour', v_ahora + interval '3 hours'
      from public.turnos where nombre = 'Tarde';
  insert into public.asignaciones_turno(id, operador_id, zona_id, turno_id, inicio, fin)
    select posterior, v_ids[2], z, id, v_ahora - interval '30 minutes', v_ahora + interval '4 hours'
      from public.turnos where nombre = 'Tarde';
  insert into pg_temp.contexto values (jsonb_build_object('op1', v_ids[1], 'op2', v_ids[2],
    'tec', v_ids[3], 'sup', v_ids[4], 'zona', z, 'otra_zona', z2, 'a', a, 'b', b, 'aj', aj,
    'posterior', posterior, 'vencida', vencida, 'futura', futura, 'r', r, 'r2', r2, 'tipo', tipo));
end;
$$;
grant select, update on pg_temp.contexto to authenticated;
grant select on pg_temp.contexto to anon;
do $$
declare v_schema text;
begin
  select nspname into v_schema from pg_namespace where oid = pg_my_temp_schema();
  execute format('grant usage on schema %I to authenticated, anon', v_schema);
end;
$$;
create function pg_temp.comprobar(p_ok boolean, p_mensaje text)
returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FALLO: %', p_mensaje; end if;
end;
$$;
create function pg_temp.rechazar(p_sql text, p_codigo text)
returns void language plpgsql as $$
declare v_codigo text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_codigo = returned_sqlstate;
  end;
  if v_codigo is distinct from p_codigo then
    raise exception 'FALLO: SQLSTATE esperado %, recibido %, SQL %', p_codigo, v_codigo, p_sql;
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', (select datos->>'op1' from pg_temp.contexto), true);
do $$
declare d jsonb; o uuid; o2 uuid; an uuid; re uuid; snap jsonb;
begin
  select datos into d from pg_temp.contexto;
  perform pg_temp.comprobar((select count(*) from public.zonas where id in ((d->>'zona')::uuid, (d->>'otra_zona')::uuid)) = 2,
    'Operador consulta todas las zonas');
  perform pg_temp.comprobar((select count(*) from public.perfiles where id = (d->>'op2')::uuid) = 1,
    'Puede identificar al entrante por nombre');
  perform pg_temp.comprobar((select count(*) from public.asignaciones_turno where id = (d->>'vencida')::uuid) = 1,
    'Conserva lectura de asignaciones propias históricas');
  perform pg_temp.comprobar((select count(*) from public.asignaciones_turno where id = (d->>'b')::uuid) = 1,
    'Operador consulta asignación entrante de su zona sin recursión RLS');
  perform pg_temp.comprobar((select count(*) from public.asignaciones_turno where id = (d->>'aj')::uuid) = 0,
    'Operador no consulta asignaciones ajenas de otra zona');
  perform pg_temp.rechazar('update public.asignaciones_turno set fin = fin + interval ''1 hour''', '42501');
  perform pg_temp.rechazar(format('select public.entregar_relevo(%L,%L)', d->>'a', d->>'posterior'), '22023');
  perform pg_temp.rechazar(format('select public.registrar_ocurrencia(%L,%L,%L,%L)', d->>'aj', d->>'tipo', 'Lugar', 'Ajena'), '42501');
  perform pg_temp.rechazar(format('select public.registrar_ocurrencia(%L,%L,%L,%L,%L)', d->>'a', d->>'tipo', 'Lugar', 'Inválida', d->>'r2'), '22023');
  perform pg_temp.rechazar(format('select public.registrar_ocurrencia(%L,%L,%L,%L)', d->>'vencida', d->>'tipo', 'Lugar', 'Vencida'), '42501');
  perform pg_temp.rechazar(format('select public.registrar_ocurrencia(%L,%L,%L,%L)', d->>'futura', d->>'tipo', 'Lugar', 'Futura'), '42501');
  perform pg_temp.rechazar(format('update public.perfiles set rol = %L where id = %L', 'supervisor', d->>'op1'), '42501');
  perform pg_temp.rechazar('delete from public.ocurrencias', '42501');
  perform pg_temp.rechazar('update public.ocurrencias set estado = ''cerrada''', '42501');
  perform pg_temp.rechazar('insert into public.confirmaciones_cierre default values', '42501');
  perform pg_temp.rechazar('select cuaderno_privado.exigir_asignacion(null)', '42501');
  o := public.registrar_ocurrencia((d->>'a')::uuid, (d->>'tipo')::uuid, 'Ubicación ficticia', 'Sin reservorio');
  o2 := public.registrar_ocurrencia((d->>'a')::uuid, (d->>'tipo')::uuid, 'Ubicación ficticia', 'Con reservorio', (d->>'r')::uuid);
  perform pg_temp.comprobar((select reservorio_id is null and estado = 'pendiente' and creado_por = auth.uid()
    and fecha_creacion is not null from public.ocurrencias where id = o), 'Registro, autor y fecha');
  perform pg_temp.rechazar(format('select public.confirmar_cierre(%L)', o), '42501');
  an := public.registrar_anotacion(o, (d->>'a')::uuid, 'En atención');
  perform pg_temp.comprobar((select estado = 'en_atencion' from public.ocurrencias where id = o), 'Cambio por anotación');
  perform pg_temp.comprobar((select usuario_id = auth.uid() and asignacion_id = (d->>'a')::uuid
    and descripcion = 'En atención' from public.anotaciones where id = an), 'Responsable y contenido de anotación');
  re := public.entregar_relevo((d->>'a')::uuid, (d->>'b')::uuid, 'Entrega ficticia');
  select contenido into snap from public.relevos_turno where id = re;
  perform pg_temp.comprobar(jsonb_array_length(snap) = 2, 'Instantánea incluye ambas ocurrencias');
  perform pg_temp.rechazar(format('select public.entregar_relevo(%L,%L)', d->>'a', d->>'b'), '23505');
  perform pg_temp.rechazar(format('select public.recibir_relevo(%L)', re), '42501');
  perform public.registrar_solucion(o, (d->>'a')::uuid, 'Solución ficticia');
  perform public.registrar_solucion(o2, (d->>'a')::uuid, 'Segunda solución ficticia');
  perform pg_temp.comprobar((select estado = 'solucionada_por_confirmar' and fecha_solucion is not null
    and fecha_cierre is null from public.ocurrencias where id = o), 'Solución sin cierre prematuro');
  perform pg_temp.comprobar((select count(*) from public.anotaciones where ocurrencia_id = o) = 2, 'Historial conservado');
  perform pg_temp.comprobar((select contenido = snap and fecha_corte = fecha_entrega
    from public.relevos_turno where id = re), 'Entrega inmutable tras solución');
  perform pg_temp.rechazar(format('select public.registrar_anotacion(%L,%L,%L)', o, d->>'a', 'Tardía'), '22023');
  update pg_temp.contexto set datos = d || jsonb_build_object('o', o, 'o2', o2, 're', re, 'snapshot', snap);
end;
$$;

select set_config('request.jwt.claim.sub', (select datos->>'tec' from pg_temp.contexto), true);
do $$
declare d jsonb;
begin
  select datos into d from pg_temp.contexto;
  perform pg_temp.comprobar((select count(*) from public.ocurrencias where zona_id = (d->>'zona')::uuid) = 2, 'Técnico consulta');
  perform pg_temp.rechazar(format('select public.registrar_ocurrencia(%L,%L,%L,%L)', d->>'a', d->>'tipo', 'Lugar', 'Suplantación'), '42501');
  perform pg_temp.comprobar(public.confirmar_cierre((d->>'o')::uuid) = 'solucionada_por_confirmar', 'Primera confirmación');
  perform pg_temp.rechazar(format('select public.confirmar_cierre(%L)', d->>'o'), '23505');
end;
$$;
select set_config('request.jwt.claim.sub', (select datos->>'sup' from pg_temp.contexto), true);
do $$
declare d jsonb;
begin
  select datos into d from pg_temp.contexto;
  perform pg_temp.comprobar(public.confirmar_cierre((d->>'o')::uuid) = 'cerrada', 'Cierre con ambos roles');
  perform pg_temp.comprobar((select fecha_cierre >= fecha_solucion from public.ocurrencias where id = (d->>'o')::uuid), 'Fecha cierre');
  perform pg_temp.comprobar((select count(*) from public.confirmaciones_cierre where ocurrencia_id = (d->>'o')::uuid) = 2, 'Dos confirmaciones exactas');
  perform pg_temp.comprobar(public.confirmar_cierre((d->>'o2')::uuid) = 'solucionada_por_confirmar', 'Orden inverso: supervisor primero');
end;
$$;
select set_config('request.jwt.claim.sub', (select datos->>'tec' from pg_temp.contexto), true);
select pg_temp.comprobar(public.confirmar_cierre((select (datos->>'o2')::uuid from pg_temp.contexto)) = 'cerrada', 'Orden inverso: técnico cierra');
select set_config('request.jwt.claim.sub', (select datos->>'op2' from pg_temp.contexto), true);
do $$
declare d jsonb; f timestamptz;
begin
  select datos into d from pg_temp.contexto;
  f := public.recibir_relevo((d->>'re')::uuid);
  perform pg_temp.comprobar(f is not null and (select contenido = d->'snapshot' and fecha_recepcion = f
    from public.relevos_turno where id = (d->>'re')::uuid), 'Recepción global conserva información entregada');
  perform pg_temp.rechazar(format('select public.recibir_relevo(%L)', d->>'re'), '23505');
end;
$$;
select set_config('request.jwt.claim.sub', (select datos->>'op1' from pg_temp.contexto), true);
do $$
declare d jsonb;
begin
  select datos into d from pg_temp.contexto;
  perform pg_temp.comprobar((select count(*) from public.ocurrencias o join public.perfiles p on p.id = o.creado_por
    where o.id = (d->>'o')::uuid) = 1, 'Nombre de responsable de ocurrencia');
  perform pg_temp.comprobar((select count(*) from public.anotaciones a join public.perfiles p on p.id = a.usuario_id
    where a.ocurrencia_id = (d->>'o')::uuid) = 2, 'Nombres en anotaciones');
  perform pg_temp.comprobar((select count(*) from public.confirmaciones_cierre c join public.perfiles p on p.id = c.usuario_id
    where c.ocurrencia_id = (d->>'o')::uuid) = 2, 'Nombres de técnico y supervisor visibles al operador');
end;
$$;
-- An authenticated identity without an active profile sees nothing and cannot write.
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
select pg_temp.comprobar((select count(*) from public.ocurrencias) = 0, 'Sin perfil no consulta');
select pg_temp.comprobar((select count(*) from public.perfiles) = 0, 'Sin perfil no consulta directorio');
select pg_temp.comprobar((select count(*) from public.asignaciones_turno) = 0, 'Sin perfil no consulta asignaciones');
select pg_temp.rechazar('select public.confirmar_cierre(null)', '42501');
set local role anon;
select pg_temp.rechazar('select * from public.ocurrencias', '42501');
select pg_temp.rechazar('select public.confirmar_cierre(null)', '42501');
reset role;
-- Constraints are tested as owner too, so an FK failure cannot be confused with RLS.
do $$
declare d jsonb;
begin
  select datos into d from pg_temp.contexto;
  perform pg_temp.rechazar(format('insert into public.reservorios(zona_id,nombre) values (%L,%L)', gen_random_uuid(), 'Huérfano'), '23503');
  perform pg_temp.rechazar(format('update public.ocurrencias set reservorio_id=%L where id=%L', d->>'r2', d->>'o'), '23503');
  perform pg_temp.rechazar(format('update public.ocurrencias set creado_por=%L where id=%L', d->>'op2', d->>'o'), '23503');
  perform pg_temp.rechazar(format('update public.anotaciones set asignacion_id=%L where ocurrencia_id=%L', d->>'aj', d->>'o'), '23503');
end;
$$;
-- Ambiguous first successor: no arbitrary UUID tie-break is permitted.
insert into public.asignaciones_turno(operador_id, zona_id, turno_id, inicio, fin)
select (d.datos->>'op1')::uuid, a.zona_id, a.turno_id, a.inicio, a.fin
from pg_temp.contexto d join public.asignaciones_turno a on a.id = (d.datos->>'b')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub', (select datos->>'op1' from pg_temp.contexto), true);
select pg_temp.rechazar(format('select public.entregar_relevo(%L,%L)', datos->>'a', datos->>'b'), '22023')
from pg_temp.contexto;
reset role;
-- Deactivation affects the caller, not visibility of historical responsible names.
-- This trusted test-only change is rolled back with all fixtures.
update public.perfiles set activo = false where id = (select (datos->>'op2')::uuid from pg_temp.contexto);
set local role authenticated;
select set_config('request.jwt.claim.sub', (select datos->>'op1' from pg_temp.contexto), true);
select pg_temp.comprobar((select count(*) from public.perfiles
  where id = (select (datos->>'op2')::uuid from pg_temp.contexto)) = 1, 'Nombre histórico inactivo permanece visible');
select set_config('request.jwt.claim.sub', (select datos->>'op2' from pg_temp.contexto), true);
select pg_temp.comprobar((select count(*) from public.perfiles) = 0, 'Lector inactivo no consulta perfiles');
select pg_temp.comprobar((select count(*) from public.asignaciones_turno) = 0, 'Lector inactivo no consulta asignaciones');
select pg_temp.comprobar((select count(*) from cuaderno_privado.zonas_operador_vigentes()) = 0, 'Auxiliar no devuelve zonas de lector inactivo');
select pg_temp.rechazar(format('select public.registrar_ocurrencia(%L,%L,%L,%L)', datos->>'b', datos->>'tipo', 'Lugar', 'Inactivo'), '42501')
from pg_temp.contexto;
reset role;
select 'OK: pruebas secuenciales; transacción revertida al terminar' as resultado;
rollback;

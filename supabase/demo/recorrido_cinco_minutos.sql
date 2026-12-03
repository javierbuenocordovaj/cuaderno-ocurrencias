-- OPTIONAL demonstration harness: run ONLY as postgres on the verified demo project.
-- It simulates four authenticated identities in SQL Editor, NOT application login.
-- All operational writes below run as authenticated through normal RPCs and RLS.
-- It commits FICTIONAL records. Use a fresh assignment pair for each rehearsal.
begin isolation level read committed;
do $$
declare
  -- MUST match configurar_cuentas.sql, including the time and UTC offset.
  v_inicio_demo timestamptz := timestamptz '2026-12-02 19:45:00-05';
  v_op1 uuid; v_op2 uuid; v_tec uuid; v_sup uuid; v_a uuid; v_b uuid;
begin
  select id into strict v_op1 from auth.users where lower(email) = 'operador.manana@example.com';
  select id into strict v_op2 from auth.users where lower(email) = 'operador.tarde@example.com';
  select id into strict v_tec from auth.users where lower(email) = 'tecnico@example.com';
  select id into strict v_sup from auth.users where lower(email) = 'supervisor@example.com';
  select id into strict v_a from public.asignaciones_turno
    where operador_id = v_op1 and zona_id = '10000000-0000-4000-8000-000000000001'
      and turno_id = '30000000-0000-4000-8000-000000000001' and inicio = v_inicio_demo - interval '10 minutes';
  select id into strict v_b from public.asignaciones_turno
    where operador_id = v_op2 and zona_id = '10000000-0000-4000-8000-000000000001'
      and turno_id = '30000000-0000-4000-8000-000000000002' and inicio = v_inicio_demo - interval '5 minutes';
  if clock_timestamp() < v_inicio_demo or clock_timestamp() >= v_inicio_demo + interval '5 minutes' then
    raise exception 'Ejecutar el recorrido dentro de los cinco minutos desde v_inicio_demo; ajustar ambos scripts antes de presentar';
  end if;
  perform set_config('cuaderno.demo', jsonb_build_object('op1',v_op1,'op2',v_op2,'tec',v_tec,'sup',v_sup,'a',v_a,'b',v_b)::text, true);
end;
$$;

-- Minute 0: morning operator registers an occurrence.
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('cuaderno.demo')::jsonb->>'op1', true);
select set_config('cuaderno.ocurrencia', public.registrar_ocurrencia(
  (current_setting('cuaderno.demo')::jsonb->>'a')::uuid,
  '40000000-0000-4000-8000-000000000001', 'Ubicación ficticia de demostración', 'Fuga ficticia, sin datos reales')::text, true);

-- Minute 1: follow-up, then identification of the next operator through RLS.
select public.registrar_anotacion(current_setting('cuaderno.ocurrencia')::uuid,
  (current_setting('cuaderno.demo')::jsonb->>'a')::uuid, 'Se inicia la atención ficticia');
select a.id, p.nombre_completo, a.inicio at time zone 'America/Lima' as inicio_lima
from public.asignaciones_turno a join public.perfiles p on p.id = a.operador_id
where a.id = (current_setting('cuaderno.demo')::jsonb->>'b')::uuid;
select set_config('cuaderno.relevo', public.entregar_relevo(
  (current_setting('cuaderno.demo')::jsonb->>'a')::uuid,
  (current_setting('cuaderno.demo')::jsonb->>'b')::uuid, 'Relevo ficticio con atención pendiente')::text, true);

-- Minute 2: afternoon operator receives globally, then records the solution.
select set_config('request.jwt.claim.sub', current_setting('cuaderno.demo')::jsonb->>'op2', true);
select public.recibir_relevo(current_setting('cuaderno.relevo')::uuid);
select public.registrar_solucion(current_setting('cuaderno.ocurrencia')::uuid,
  (current_setting('cuaderno.demo')::jsonb->>'b')::uuid, 'Solución ficticia registrada por el operador entrante');

-- Minutes 3 and 4: two different roles confirm in either order.
select set_config('request.jwt.claim.sub', current_setting('cuaderno.demo')::jsonb->>'tec', true);
select public.confirmar_cierre(current_setting('cuaderno.ocurrencia')::uuid);
select set_config('request.jwt.claim.sub', current_setting('cuaderno.demo')::jsonb->>'sup', true);
select public.confirmar_cierre(current_setting('cuaderno.ocurrencia')::uuid);

-- Final result, still as authenticated. Names are resolved through profile RLS.
select o.id, o.estado, creador.nombre_completo as registrado_por,
  (select jsonb_agg(jsonb_build_object('responsable', p.nombre_completo, 'nota', a.descripcion,
    'estado', a.estado_resultante) order by a.fecha_hora, a.id)
    from public.anotaciones a join public.perfiles p on p.id = a.usuario_id where a.ocurrencia_id = o.id) as seguimiento,
  (select jsonb_agg(jsonb_build_object('rol', c.rol_confirmante, 'responsable', p.nombre_completo))
    from public.confirmaciones_cierre c join public.perfiles p on p.id = c.usuario_id where c.ocurrencia_id = o.id) as confirmaciones,
  r.fecha_corte at time zone 'America/Lima' as corte_lima,
  r.fecha_recepcion at time zone 'America/Lima' as recepcion_lima,
  (select item->>'estado' from jsonb_array_elements(r.contenido) item where item->>'id' = o.id::text) as estado_entregado
from public.ocurrencias o join public.perfiles creador on creador.id = o.creado_por
join public.relevos_turno r on r.id = current_setting('cuaderno.relevo')::uuid
where o.id = current_setting('cuaderno.ocurrencia')::uuid;
-- Expected: cerrada; two named confirmations; delivered snapshot remains en_atencion.
commit;

-- Run only in the verified DEMO project as postgres, after creating users in Auth UI.
-- Set the same explicit anchor in this file and recorrido_cinco_minutos.sql.
-- These are fictional overlapping assignments, not the catalog shift hours.
-- Does not create Auth users, change existing roles or update previous assignments.
begin;
do $$
declare
  v_inicio_demo timestamptz := timestamptz '2026-12-02 19:45:00-05';
  v_correos text[] := array['operador.manana@example.com', 'operador.tarde@example.com',
    'tecnico@example.com', 'supervisor@example.com'];
  v_nombres text[] := array['Operador de mañana', 'Operador de tarde', 'Técnico de demostración', 'Supervisor de demostración'];
  v_roles text[] := array['operador', 'operador', 'tecnico', 'supervisor'];
  v_usuarios uuid[] := array[]::uuid[];
  v_id uuid; v_inicio timestamptz; v_fin timestamptz; i integer;
  v_asignaciones uuid[] := array[]::uuid[];
begin
  for i in 1..4 loop
    select id into strict v_id from auth.users where lower(email) = v_correos[i];
    v_usuarios := array_append(v_usuarios, v_id);
    insert into public.perfiles(id, nombre_completo, rol) values (v_id, v_nombres[i], v_roles[i])
      on conflict (id) do nothing;
    if not exists (select 1 from public.perfiles where id = v_id and rol = v_roles[i] and activo) then
      raise exception 'Perfil existente incompatible; revisar manualmente, sin cambiar roles automáticamente';
    end if;
  end loop;
  for i in 1..2 loop
    v_inicio := v_inicio_demo - case when i = 1 then interval '10 minutes' else interval '5 minutes' end;
    v_fin := v_inicio_demo + case when i = 1 then interval '20 minutes' else interval '30 minutes' end;
    insert into public.asignaciones_turno(operador_id, zona_id, turno_id, inicio, fin)
      values (v_usuarios[i], '10000000-0000-4000-8000-000000000001',
        case when i = 1 then '30000000-0000-4000-8000-000000000001'::uuid
          else '30000000-0000-4000-8000-000000000002'::uuid end, v_inicio, v_fin)
      on conflict (operador_id, zona_id, turno_id, inicio) do nothing;
    if not exists (select 1 from public.asignaciones_turno where operador_id = v_usuarios[i]
      and zona_id = '10000000-0000-4000-8000-000000000001'
      and turno_id = case when i = 1 then '30000000-0000-4000-8000-000000000001'::uuid
        else '30000000-0000-4000-8000-000000000002'::uuid end and inicio = v_inicio and fin = v_fin) then
      raise exception 'Asignación existente incompatible; revisar manualmente';
    end if;
    select id into strict v_id from public.asignaciones_turno
      where operador_id = v_usuarios[i] and zona_id = '10000000-0000-4000-8000-000000000001'
        and turno_id = case when i = 1 then '30000000-0000-4000-8000-000000000001'::uuid
          else '30000000-0000-4000-8000-000000000002'::uuid end and inicio = v_inicio;
    v_asignaciones := array_append(v_asignaciones, v_id);
  end loop;
  -- Detect conflicting schedules before the presentation, without rewriting history.
  if (select min(inicio) from public.asignaciones_turno
      where zona_id = '10000000-0000-4000-8000-000000000001' and inicio > v_inicio_demo - interval '10 minutes')
      is distinct from v_inicio_demo - interval '5 minutes'
    or (select count(*) from public.asignaciones_turno
      where zona_id = '10000000-0000-4000-8000-000000000001' and inicio = v_inicio_demo - interval '5 minutes') <> 1
    or (select count(*) from public.asignaciones_turno
      where zona_id = '10000000-0000-4000-8000-000000000001' and inicio = v_inicio_demo - interval '10 minutes') <> 1 then
    raise exception 'La programación se cruza con otras asignaciones; elegir otra ventana sin borrar el historial';
  end if;
  raise notice 'Saliente: %, entrante: %. Inicio demo (Lima): %',
    v_asignaciones[1], v_asignaciones[2], v_inicio_demo at time zone 'America/Lima';
end;
$$;
select p.nombre_completo, p.rol, a.id as asignacion_id,
  a.inicio at time zone 'America/Lima' as inicio_lima, a.fin at time zone 'America/Lima' as fin_lima
from public.perfiles p left join public.asignaciones_turno a on a.operador_id = p.id
where p.id in (select id from auth.users where email in ('operador.manana@example.com',
  'operador.tarde@example.com', 'tecnico@example.com', 'supervisor@example.com'))
order by p.nombre_completo, a.inicio;
commit;

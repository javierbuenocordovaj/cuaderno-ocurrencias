-- Preparación independiente 003.2: SOLO después de aplicar y verificar la migración.
-- Ejecutar como postgres, únicamente en el proyecto ficticio revisado.
-- Reutiliza cuatro cuentas; NO crea usuarios ni cambia sus roles/nombres.
begin;
do $$
declare
  -- Cubre siete días completos, incluida la noche que termina hoy. Ajustar tras preflight.
  v_desde date := (clock_timestamp() at time zone 'America/Lima')::date-1;
  v_correos text[] := array['operador.manana@example.com','operador.tarde@example.com','tecnico@example.com','supervisor@example.com'];
  v_roles text[] := array['operador','operador','tecnico','supervisor'];
  v_codigos text[] := array['OP-DEMO-001','OP-DEMO-002','TEC-DEMO-001','SUP-DEMO-001'];
  v_usuarios uuid[] := '{}'; v_zonas uuid[] := array[
    '10000000-0000-4000-8000-000000000001'::uuid,'10000000-0000-4000-8000-000000000002'::uuid];
  v_usuario uuid; v_id uuid; v_inicio timestamptz; v_fin timestamptz;
  v_t public.turnos; v_i int; v_d int;
begin
  perform pg_advisory_xact_lock(hashtext('demo-funcional-0032'));
  for v_i in 1..4 loop
    select p.id into strict v_usuario from auth.users u join public.perfiles p on p.id=u.id
      where lower(u.email)=v_correos[v_i] and p.activo and p.rol=v_roles[v_i];
    if exists(select 1 from public.perfiles where id=v_usuario and codigo_trabajador is not null
      and codigo_trabajador<>v_codigos[v_i]) then
      raise exception 'Código existente incompatible: revisar sin sobrescribir'; end if;
    update public.perfiles set codigo_trabajador=v_codigos[v_i] where id=v_usuario and codigo_trabajador is null;
    v_usuarios := array_append(v_usuarios,v_usuario);
  end loop;
  for v_d in 0..6 loop
    for v_t in select * from public.turnos where vigente order by hora_inicio loop
      for v_i in 1..2 loop
        v_inicio := ((v_desde+v_d)+v_t.hora_inicio) at time zone 'America/Lima';
        v_fin := v_inicio+interval '8 hours';
        v_id := md5('demo0032|'||(v_desde+v_d)::text||'|'||v_i||'|'||v_t.id)::uuid;
        if exists(select 1 from public.asignaciones_turno where id=v_id) then
          if not exists(select 1 from public.asignaciones_turno where id=v_id and operador_id=v_usuarios[v_i]
            and zona_id=v_zonas[v_i] and turno_id=v_t.id and inicio=v_inicio and fin=v_fin) then
            raise exception 'Asignación demo incompatible'; end if;
        else
          insert into public.asignaciones_turno(id,operador_id,zona_id,turno_id,inicio,fin)
            values(v_id,v_usuarios[v_i],v_zonas[v_i],v_t.id,v_inicio,v_fin);
        end if;
      end loop;
    end loop;
  end loop;
end;
$$;
select p.codigo_trabajador,p.rol,a.zona_id,t.nombre,
  a.inicio at time zone 'America/Lima' as inicio_lima,a.fin at time zone 'America/Lima' as fin_lima
from public.perfiles p left join public.asignaciones_turno a on a.operador_id=p.id
left join public.turnos t on t.id=a.turno_id
where p.codigo_trabajador in ('OP-DEMO-001','OP-DEMO-002','TEC-DEMO-001','SUP-DEMO-001')
  and (a.fin>clock_timestamp() or a.id is null) order by p.codigo_trabajador,a.inicio;
commit;

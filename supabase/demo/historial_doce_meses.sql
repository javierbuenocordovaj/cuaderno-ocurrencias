-- CARGA INDEPENDIENTE. NO ejecutada. Solo postgres en un proyecto ficticio aprobado.
-- No hay privilegios especiales ni excepción de seguridad para la aplicación.
-- La carga administrativa pasa por constraints, triggers y FK normales.
begin;
create temp table lote_historial_0032(asignacion_id uuid primary key) on commit drop;
do $$
declare
  v_desde date := (date_trunc('month',clock_timestamp() at time zone 'America/Lima')-interval '12 months')::date;
  v_m int; v_d int; v_i int; v_j int; v_dia date; v_inicio timestamptz; v_fecha timestamptz;
  v_a uuid; v_s uuid; v_o uuid; v_tipo uuid; v_zona uuid; v_turno uuid; v_heredado uuid;
  v_cat text; v_sev text; v_ids uuid[]; v_horas time[] := array[time '06:00',time '14:00',time '22:00'];
  v_zonas uuid[] := array['10000000-0000-4000-8000-000000000001'::uuid,
    '10000000-0000-4000-8000-000000000002'::uuid,'10000000-0000-4000-8000-000000000003'::uuid];
  v_tipos uuid[]; v_ultimo_fin timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('historial-0032'));
  select array_agg(id order by codigo_trabajador) into v_ids from public.perfiles
    where codigo_trabajador in ('OP-DEMO-001','OP-DEMO-002') and activo and rol='operador';
  if coalesce(cardinality(v_ids),0)<>2 then raise exception 'Preparar primero las cuatro cuentas existentes y sus códigos ficticios'; end if;
  if (select count(*) from public.perfiles where activo and
    ((codigo_trabajador='TEC-DEMO-001' and rol='tecnico') or (codigo_trabajador='SUP-DEMO-001' and rol='supervisor')))<>2 then
    raise exception 'Falta técnico o supervisor de demostración'; end if;
  insert into pg_temp.lote_historial_0032 select md5('hist0032|'||v_desde||'|'||m||'|'||d||'|'||i)::uuid
    from generate_series(0,11) m cross join generate_series(1,5) d cross join generate_series(1,2) i;
  if exists(select 1 from public.asignaciones_turno where id in (select asignacion_id from pg_temp.lote_historial_0032)) then
    raise exception 'Carga histórica ya existente: no repetir ni sobrescribir'; end if;
  select array_agg(id order by id) into v_tipos from public.tipos_ocurrencia
    where id between '41000000-0000-4000-8000-000000000001'::uuid and '41000000-0000-4000-8000-000000000010'::uuid;
  if coalesce(cardinality(v_tipos),0)<>10 then raise exception 'Catálogo 003.2 incompleto'; end if;
  for v_m in select generate_series(0,11) loop
    for v_d in 1..5 loop
      v_dia := (v_desde+make_interval(months=>v_m))::date+(v_d*6-4);
      for v_i in 1..2 loop
        v_zona := v_zonas[1+mod(v_m+v_i-1,3)];
        v_inicio := (v_dia+v_horas[1+mod(v_m+v_d,3)]) at time zone 'America/Lima';
        select id into strict v_turno from public.turnos where vigente and hora_inicio=v_horas[1+mod(v_m+v_d,3)];
        v_a := md5('hist0032|'||v_desde||'|'||v_m||'|'||v_d||'|'||v_i)::uuid;
        v_s := md5(v_a::text||'|sesion')::uuid;
        insert into public.asignaciones_turno(id,operador_id,zona_id,turno_id,inicio,fin)
          values(v_a,v_ids[v_i],v_zona,v_turno,v_inicio,v_inicio+interval '8 hours');
        insert into public.sesiones_turno(id,asignacion_id,zona_id,operador_id,ingreso,salida)
          values(v_s,v_a,v_zona,v_ids[v_i],v_inicio+interval '3 minutes',v_inicio+interval '7 hours 45 minutes');
        -- Una quinta sesión mensual por operador sin registros ni seguimientos.
        if v_d=5 then continue; end if;
        select id into v_heredado from public.ocurrencias where zona_id=v_zona and estado='pendiente'
          and fecha_creacion<v_inicio and asignacion_id in (select asignacion_id from pg_temp.lote_historial_0032)
          order by fecha_creacion,id limit 1;
        if v_heredado is not null then
          v_fecha := v_inicio+interval '30 minutes';
          insert into public.anotaciones(ocurrencia_id,zona_id,usuario_id,asignacion_id,sesion_id,
            descripcion,estado_resultante,evento,fecha_hora) values(v_heredado,v_zona,v_ids[v_i],v_a,v_s,
              'Acción ficticia sobre pendiente heredado','pendiente','seguimiento',v_fecha);
          if mod(v_d+v_m,2)=0 then
            v_fecha := v_inicio+interval '1 hour';
            insert into public.anotaciones(ocurrencia_id,zona_id,usuario_id,asignacion_id,sesion_id,
              descripcion,estado_resultante,evento,fecha_hora) values(v_heredado,v_zona,v_ids[v_i],v_a,v_s,
                'Finalización ficticia posterior','finalizada','finalizacion',v_fecha);
            update public.ocurrencias set estado='finalizada',finalizado_por=v_ids[v_i],fecha_finalizacion=v_fecha,
              fecha_solucion=v_fecha,fecha_cierre=v_fecha where id=v_heredado;
          end if;
        end if;
        for v_j in 1..(3+mod(v_d+v_m,3)) loop
          v_cat := case when mod(v_j+v_m+v_i,2)=0 then 'actividad' else 'incidencia' end;
          v_tipo := v_tipos[1+mod(v_j+v_m+v_d,5)+case when v_cat='incidencia' then 5 else 0 end];
          v_sev := case when v_cat='incidencia' then (array['baja','media','alta'])[1+mod(v_j+v_m+v_i,3)] end;
          v_o := md5(v_a::text||'|registro|'||v_j)::uuid;
          v_fecha := v_inicio+interval '2 hours'+v_j*interval '10 minutes';
          insert into public.ocurrencias(id,zona_id,tipo_id,categoria,asignacion_id,sesion_id,creado_por,
            ubicacion,descripcion,motivo,severidad,fecha_creacion) values(v_o,v_zona,v_tipo,v_cat,v_a,v_s,v_ids[v_i],
              'Sector ficticio '||(v_j+v_m),'Registro ficticio '||v_m||'-'||v_d||'-'||v_j,
              case when v_cat='actividad' then 'Rutina ficticia programada' else 'Condición operativa ficticia' end,v_sev,v_fecha);
          if mod(v_j+v_d+v_i,3)<>0 then
            v_fecha := v_fecha+(30+10*v_j)*interval '1 minute';
            insert into public.anotaciones(ocurrencia_id,zona_id,usuario_id,asignacion_id,sesion_id,
              descripcion,estado_resultante,evento,fecha_hora) values(v_o,v_zona,v_ids[v_i],v_a,v_s,
                'Finalización ficticia del registro','finalizada','finalizacion',v_fecha);
            update public.ocurrencias set estado='finalizada',finalizado_por=v_ids[v_i],fecha_finalizacion=v_fecha,
              fecha_solucion=v_fecha,fecha_cierre=v_fecha where id=v_o;
          end if;
        end loop;
      end loop;
    end loop;
  end loop;
  -- Garantizar orden cronológico de toda la carga; nunca insertar fechas futuras.
  select max(salida) into v_ultimo_fin from public.sesiones_turno where asignacion_id in
    (select md5('hist0032|'||v_desde||'|'||m||'|'||d||'|'||i)::uuid
      from generate_series(0,11) m cross join generate_series(1,5) d cross join generate_series(1,2) i);
  if v_ultimo_fin>=date_trunc('month',clock_timestamp() at time zone 'America/Lima') at time zone 'America/Lima' then
    raise exception 'Carga fuera de los doce meses completos'; end if;
end;
$$;
-- Integridad global de fechas/autores de los registros generados por este modelo.
do $$
begin
  if exists(select 1 from public.ocurrencias o join public.sesiones_turno s on s.id=o.sesion_id
    join public.asignaciones_turno a on a.id=s.asignacion_id where a.id in (select asignacion_id from pg_temp.lote_historial_0032) and
    (o.fecha_creacion<s.ingreso or o.fecha_creacion>=a.fin or o.creado_por<>s.operador_id)) then
    raise exception 'Integridad histórica de creación inválida'; end if;
  if exists(select 1 from public.anotaciones n join public.sesiones_turno s on s.id=n.sesion_id
    join public.asignaciones_turno a on a.id=s.asignacion_id join public.ocurrencias o on o.id=n.ocurrencia_id
    where a.id in (select asignacion_id from pg_temp.lote_historial_0032) and
      (n.fecha_hora<s.ingreso or n.fecha_hora>=a.fin or (s.salida is not null and n.fecha_hora>s.salida)
      or n.fecha_hora<o.fecha_creacion or n.usuario_id<>s.operador_id)) then
    raise exception 'Integridad histórica de seguimiento inválida'; end if;
end;
$$;
select mes,categoria,estado,count(*) from public.reporte_registros group by mes,categoria,estado order by mes,categoria,estado;
commit;

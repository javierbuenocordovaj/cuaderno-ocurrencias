-- Suite 003.2, NO ejecutada. Ejecutar como postgres SOLO en copia aislada con
-- ambas migraciones, seed y los cuatro perfiles ficticios existentes, sin otras
-- programaciones vigentes. No crea usuarios ni toca un proyecto remoto.
-- Cada efecto y fixture desaparece con ROLLBACK. Error => detener el cliente.
begin isolation level read committed;
create temp table contexto_0032(datos jsonb) on commit drop;
create function pg_temp.comprobar(p_ok boolean,p_mensaje text)
returns void language plpgsql as $$ begin
  if p_ok is distinct from true then raise exception 'FALLO: %',p_mensaje; end if;
end; $$;
create function pg_temp.rechazar(p_sql text,p_codigo text)
returns void language plpgsql as $$ declare v_codigo text; begin
  begin execute p_sql; exception when others then get stacked diagnostics v_codigo=returned_sqlstate; end;
  if v_codigo is distinct from p_codigo then raise exception 'SQLSTATE esperado %, recibido %',p_codigo,v_codigo; end if;
end; $$;
do $$
declare v_ids uuid[]; z uuid:=gen_random_uuid(); z2 uuid:=gen_random_uuid();
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); ap uuid:=gen_random_uuid();
  s uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); otro uuid:=gen_random_uuid();
  a_olvidada uuid:=gen_random_uuid(); s_olvidada uuid:=gen_random_uuid();
  v_ahora timestamp:=clock_timestamp() at time zone 'America/Lima'; v_inicio timestamptz;
  v_t uuid; v_tp uuid; v_i int; v_in time; v_categoria uuid:='41000000-0000-4000-8000-000000000006';
begin
  select array_agg(p.id order by x.n) into v_ids from (values
    (1,'operador.manana@example.com','operador'),(2,'operador.tarde@example.com','operador'),
    (3,'tecnico@example.com','tecnico'),(4,'supervisor@example.com','supervisor')) x(n,email,rol)
    join auth.users u on lower(u.email)=x.email join public.perfiles p on p.id=u.id and p.activo and p.rol=x.rol;
  if coalesce(cardinality(v_ids),0)<>4 then raise exception 'Se requieren cuatro cuentas/perfiles ficticios existentes'; end if;
  v_in:=case when v_ahora::time>=time '22:00' or v_ahora::time<time '06:00' then time '22:00'
    when v_ahora::time>=time '14:00' then time '14:00' else time '06:00' end;
  v_inicio:=((v_ahora::date-case when v_ahora::time<time '06:00' then 1 else 0 end)+v_in) at time zone 'America/Lima';
  select id into strict v_t from public.turnos where vigente and hora_inicio=v_in;
  select id into strict v_tp from public.turnos where vigente and hora_inicio=(
    (v_inicio-interval '8 hours') at time zone 'America/Lima')::time;
  if exists(select 1 from public.asignaciones_turno where operador_id=any(v_ids[1:2])
    and inicio<v_inicio+interval '8 hours' and fin>v_inicio-interval '8 hours') then
    raise exception 'La suite requiere copia aislada sin programación concurrente de estos operadores'; end if;
  insert into public.zonas(id,nombre) values(z,'Prueba 0032 '||z),(z2,'Prueba 0032 '||z2);
  insert into public.reservorios(id,zona_id,nombre) values(r,z2,'Reservorio ficticio ajeno');
  insert into public.asignaciones_turno(id,operador_id,zona_id,turno_id,inicio,fin) values
    (ap,v_ids[2],z,v_tp,v_inicio-interval '8 hours',v_inicio),
    (a,v_ids[1],z,v_t,v_inicio,v_inicio+interval '8 hours'),
    (b,v_ids[2],z2,v_t,v_inicio,v_inicio+interval '8 hours');
  insert into public.sesiones_turno(id,asignacion_id,zona_id,operador_id,ingreso,salida)
    values(s,ap,z,v_ids[2],v_inicio-interval '8 hours',null);
  -- Dos bloqueos independientes: otro operador de la misma zona y el mismo
  -- operador en otra zona. Ninguna de las dos sesiones tiene salida conocida.
  insert into public.asignaciones_turno(id,operador_id,zona_id,turno_id,inicio,fin)
    values(a_olvidada,v_ids[1],z2,v_t,v_inicio-interval '24 hours',v_inicio-interval '16 hours');
  insert into public.sesiones_turno(id,asignacion_id,zona_id,operador_id,ingreso)
    values(s_olvidada,a_olvidada,z2,v_ids[1],v_inicio-interval '24 hours');
  insert into public.ocurrencias(id,zona_id,tipo_id,categoria,asignacion_id,sesion_id,creado_por,
    ubicacion,descripcion,motivo,severidad,fecha_creacion) values(otro,z,v_categoria,'incidencia',ap,s,v_ids[2],
      'Lugar ficticio','Pendiente heredado','Motivo ficticio','media',v_inicio-interval '7 hours');
  insert into pg_temp.contexto_0032 values(jsonb_build_object('op1',v_ids[1],'op2',v_ids[2],
    'tec',v_ids[3],'sup',v_ids[4],'z',z,'z2',z2,'a',a,'b',b,'reservorio_ajeno',r,'heredado',otro,'olvidada_zona',s,'olvidada_operador',s_olvidada));
  -- Catálogo nocturno y adyacencia [inicio,fin); no se espera ocho horas para cerrar.
  v_inicio:=((v_ahora::date+30)+time '22:00') at time zone 'America/Lima';
  select id into strict v_t from public.turnos where vigente and nombre='Noche';
  insert into public.asignaciones_turno(operador_id,zona_id,turno_id,inicio,fin)
    values(v_ids[1],z,v_t,v_inicio,v_inicio+interval '8 hours');
  perform pg_temp.comprobar(((v_inicio+interval '8 hours') at time zone 'America/Lima')::time=time '06:00','Noche hasta siguiente día');
  perform pg_temp.rechazar(format('insert into public.asignaciones_turno(operador_id,zona_id,turno_id,inicio,fin) values(%L,%L,%L,%L,%L)',
    v_ids[1],z2,v_t,v_inicio,v_inicio+interval '8 hours'),'23505');
  perform pg_temp.rechazar(format('insert into public.asignaciones_turno(operador_id,zona_id,turno_id,inicio,fin) values(%L,%L,%L,%L,%L)',
    v_ids[2],z,v_t,v_inicio,v_inicio+interval '8 hours'),'23505');
  perform pg_temp.rechazar(format('insert into public.asignaciones_turno(operador_id,zona_id,turno_id,inicio,fin) values(%L,%L,%L,%L,%L)',
    v_ids[1],z,v_t,v_inicio+interval '1 day',v_inicio+interval '1 day 7 hours'),'22023');
  select id into strict v_t from public.turnos where vigente and nombre='Mañana';
  insert into public.asignaciones_turno(operador_id,zona_id,turno_id,inicio,fin)
    values(v_ids[1],z,v_t,v_inicio+interval '8 hours',v_inicio+interval '16 hours');
end; $$;
grant select,update on pg_temp.contexto_0032 to authenticated;
do $$ declare n text; begin
  select nspname into n from pg_namespace where oid=pg_my_temp_schema();
  execute format('grant usage on schema %I to authenticated,anon',n);
end; $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select datos->>'op1' from pg_temp.contexto_0032),true);
do $$
declare d jsonb; v jsonb; s uuid; o uuid; f uuid; n int;
begin
  select datos into d from pg_temp.contexto_0032;
  perform pg_temp.rechazar(format('select public.registrar_registro(%L,%L,%L,%L,%L)',
    gen_random_uuid(),'41000000-0000-4000-8000-000000000001','Lugar','Descripción','Motivo'),'42501');
  v:=public.iniciar_turno(); s:=(v->'sesion'->>'id')::uuid;
  perform pg_temp.comprobar((v->'pendientes') @> jsonb_build_array(jsonb_build_object('id',d->>'heredado')),'Pendiente automático');
  perform pg_temp.comprobar((v->'sesion'->>'operador_id')::uuid=auth.uid(),'Identidad automática');
  perform pg_temp.comprobar((select ingreso>=inicio and ingreso<fin from public.sesiones_turno s
    join public.asignaciones_turno a on a.id=s.asignacion_id where s.id=(v->'sesion'->>'id')::uuid),'Ingreso desde servidor vigente');
  perform pg_temp.rechazar('select public.iniciar_turno()','23505');
  perform pg_temp.comprobar((select cierre_administrativo is null and salida is null
    from public.sesiones_turno where id=s),'Un turno vigente no se libera por repetir inicio');
  perform pg_temp.comprobar((select cierre_administrativo is not null and salida is null
    from public.sesiones_turno where id=(d->>'olvidada_zona')::uuid),'Se libera la zona sin inventar salida');
  perform pg_temp.comprobar((select estado='pendiente' and creado_por=(d->>'op2')::uuid
    from public.ocurrencias where id=(d->>'heredado')::uuid),'La liberación conserva pendiente y autor');
  perform pg_temp.rechazar(format('select public.cerrar_turno(%L)',d->>'olvidada_operador'),'23505');
  perform pg_temp.comprobar((select count(*) from public.zonas where id=(d->>'z2')::uuid)=0,'No lee otra zona');
  perform pg_temp.rechazar('delete from public.ocurrencias','42501');
  perform pg_temp.rechazar('update public.perfiles set rol=''supervisor''','42501');
  perform pg_temp.rechazar('select public.confirmar_cierre(null)','42501');
  perform pg_temp.rechazar('select public.entregar_relevo(null,null)','42501');
  perform pg_temp.rechazar(format('select public.registrar_registro(%L,%L,%L,%L,%L)',s,
    '41000000-0000-4000-8000-000000000006','Lugar','Incidencia','Motivo'),'22023');
  perform pg_temp.rechazar(format('select public.registrar_registro(%L,%L,%L,%L,%L,%L)',s,
    '41000000-0000-4000-8000-000000000001','Lugar','Actividad','Motivo','alta'),'22023');
  perform pg_temp.rechazar(format('select public.registrar_registro(%L,%L,%L,%L,%L,null,%L)',s,
    '41000000-0000-4000-8000-000000000001','Lugar','Actividad','Motivo',d->>'reservorio_ajeno'),'22023');
  o:=public.registrar_registro(s,'41000000-0000-4000-8000-000000000001','Lugar','Actividad','Rutina');
  f:=public.registrar_registro(s,'41000000-0000-4000-8000-000000000006','Lugar','Incidencia','Motivo','alta',null,'finalizada');
  perform public.registrar_registro(s,'41000000-0000-4000-8000-000000000004','Lugar',
    'Actividad finalizada que NO aporta a resolución','Rutina',null,null,'finalizada');
  perform public.actualizar_registro(s,(d->>'heredado')::uuid,'Atención posterior');
  perform public.actualizar_registro(s,(d->>'heredado')::uuid,'Finalización posterior',true);
  perform pg_temp.comprobar((select creado_por=(d->>'op2')::uuid and finalizado_por=auth.uid()
    and estado='finalizada' and fecha_finalizacion>=fecha_creacion from public.ocurrencias where id=(d->>'heredado')::uuid),'Autor original y finalizador distintos');
  perform pg_temp.comprobar((select count(*) from public.anotaciones where ocurrencia_id=(d->>'heredado')::uuid)=2,'Historial conservado');
  perform pg_temp.comprobar(exists(select 1 from public.cuaderno_eventos where registro_id=(d->>'heredado')::uuid
    and evento='seguimiento' and estado_historico='pendiente' and estado_actual='finalizada'),
    'Seguimiento conserva estado histórico aunque el registro haya finalizado');
  perform pg_temp.comprobar(exists(select 1 from public.cuaderno_eventos where registro_id=f
    and evento='finalizacion' and estado_historico='finalizada' and estado_actual='finalizada'),
    'Finalización expone estado histórico y actual');
  perform pg_temp.comprobar((public.consultar_turno()->'registros') @> jsonb_build_array(jsonb_build_object('id',d->>'heredado')),'Heredado finalizado sigue visible en turno actual');
  select count(*) into n from public.anotaciones;
  perform pg_temp.rechazar(format('select public.cerrar_turno(%L,array[%L,%L]::uuid[])',s,o,gen_random_uuid()),'42501');
  perform pg_temp.comprobar((select count(*) from public.anotaciones)=n and
    (select salida is null from public.sesiones_turno where id=s) and
    (select estado='pendiente' from public.ocurrencias where id=o),'Fallo revierte toda la transacción de cierre');
  perform pg_temp.rechazar(format('select public.cerrar_turno(%L,array[%L,%L]::uuid[])',s,o,o),'22023');
  perform public.cerrar_turno(s,array[f]);
  perform pg_temp.comprobar((select estado='pendiente' from public.ocurrencias where id=o),'Omitido no se finaliza');
  perform pg_temp.comprobar((select estado='finalizada' from public.ocurrencias where id=f),'Finalizado conserva estado');
  perform pg_temp.rechazar(format('select public.cerrar_turno(%L)',s),'23505');
  perform pg_temp.rechazar(format('select public.actualizar_registro(%L,%L,%L)',s,o,'Fuera de turno'),'23505');
  perform pg_temp.rechazar('select public.iniciar_turno()','23505');
  update pg_temp.contexto_0032 set datos=datos||jsonb_build_object('sesion1',s,'registro',o);
end; $$;
select set_config('request.jwt.claim.sub',(select datos->>'op2' from pg_temp.contexto_0032),true);
do $$ declare s uuid; begin
  s:=(public.iniciar_turno()->'sesion'->>'id')::uuid;
  perform pg_temp.rechazar(format('select public.actualizar_registro(%L,%L,%L)',s,
    (select datos->>'registro' from pg_temp.contexto_0032),'Otra zona'),'42501');
  perform public.cerrar_turno(s);
  perform pg_temp.comprobar((select count(*) from public.ocurrencias where sesion_id=s)=0,'Cierre sin actividades');
end; $$;
-- Ambos perfiles de consulta ven todas las zonas y no escriben.
do $$ declare d jsonb; r text; v jsonb; begin
  select datos into d from pg_temp.contexto_0032;
  foreach r in array array['tec','sup'] loop
    perform set_config('request.jwt.claim.sub',d->>r,true);
    perform pg_temp.comprobar((select count(*) from public.zonas where id in ((d->>'z')::uuid,(d->>'z2')::uuid))=2,'Consulta global');
    perform pg_temp.rechazar('select public.iniciar_turno()','42501');
    perform pg_temp.rechazar(format('select public.cerrar_turno(%L)',d->>'sesion1'),'42501');
    v:=public.resumen_registros(jsonb_build_object('zona',d->>'z'));
    perform pg_temp.comprobar((v->>'total')::int=4 and (v->>'actividades')::int=2
      and (v->>'incidencias')::int=2 and (v->>'pendientes')::int=1 and (v->>'finalizadas')::int=3,'Totales sin duplicar eventos');
    perform pg_temp.comprobar((v->>'resolucion_promedio_segundos')::numeric=(
      select avg(resolucion_segundos) from public.reporte_registros
      where zona_id=(d->>'z')::uuid and categoria='incidencia' and estado='finalizada'),
      'Promedio exclusivamente de incidencias finalizadas');
    perform pg_temp.comprobar(public.resumen_registros(jsonb_build_object('zona',d->>'z','categoria','actividad'))
      ->'resolucion_promedio_segundos'='null'::jsonb,'Actividad finalizada no aporta al promedio');
    perform pg_temp.comprobar((select count(*) from public.sesiones_turno
      where id in ((d->>'olvidada_zona')::uuid,(d->>'olvidada_operador')::uuid)
        and cierre_administrativo is not null and salida is null)=2,'Se liberan operador y zona sin salida ficticia');
    perform pg_temp.comprobar((select count(*) from public.cuaderno_eventos
      where id in ((d->>'olvidada_zona')::uuid,(d->>'olvidada_operador')::uuid)
        and evento='cierre_administrativo')=2,'Vencimiento administrativo distinguible en cuaderno');
    perform pg_temp.comprobar(not exists(select 1 from public.cuaderno_eventos
      where id in ((d->>'olvidada_zona')::uuid,(d->>'olvidada_operador')::uuid)
        and evento='cierre_turno'),'No hay eventos de salida real inventados');
  end loop;
end; $$;
reset role;
-- RLS directa: un token Auth válido NO habilita perfiles inactivos, ni su propia fila.
update public.perfiles set activo=false where id in (
  select (datos->>'op1')::uuid from pg_temp.contexto_0032 union all
  select (datos->>'op2')::uuid from pg_temp.contexto_0032 union all
  select (datos->>'tec')::uuid from pg_temp.contexto_0032 union all
  select (datos->>'sup')::uuid from pg_temp.contexto_0032);
set local role authenticated;
do $$ declare d jsonb; r text; begin
  select datos into d from pg_temp.contexto_0032;
  foreach r in array array['op1','op2','tec','sup'] loop
    perform set_config('request.jwt.claim.sub',d->>r,true);
    perform pg_temp.comprobar((select count(*) from public.perfiles)=0,'Inactivo no lee ni su propio perfil');
    perform pg_temp.comprobar((select count(*) from public.ocurrencias)=0,'Inactivo no lee ocurrencias');
    perform pg_temp.comprobar((select count(*) from public.cuaderno_eventos)=0,'Inactivo no lee cuaderno');
    perform pg_temp.rechazar('select public.iniciar_turno()','42501');
  end loop;
end; $$;
reset role;
update public.perfiles set activo=true where id in (
  select (datos->>'op1')::uuid from pg_temp.contexto_0032 union all
  select (datos->>'op2')::uuid from pg_temp.contexto_0032 union all
  select (datos->>'tec')::uuid from pg_temp.contexto_0032 union all
  select (datos->>'sup')::uuid from pg_temp.contexto_0032);
-- Compatibilidad con FKs originales y nuevas: fallos reales esperados al ejecutar la suite.
do $$ declare d jsonb; begin
  select datos into d from pg_temp.contexto_0032;
  perform pg_temp.comprobar(to_regprocedure('public.registrar_ocurrencia(uuid,uuid,text,text,uuid)') is not null,
    'RPC inicial conservada como objeto');
  perform pg_temp.comprobar(not has_function_privilege('authenticated',
    'public.registrar_ocurrencia(uuid,uuid,text,text,uuid)','EXECUTE'),'RPC inicial sin permiso de escritura');
  perform pg_temp.comprobar(exists(select 1 from pg_constraint
    where conrelid='public.ocurrencias'::regclass and conname='ocurrencias_check1'),
    'Restricción inicial de fecha de solución conservada');
  perform pg_temp.rechazar(format('insert into public.ocurrencias(id,zona_id,tipo_id,categoria,asignacion_id,
    sesion_id,creado_por,ubicacion,descripcion,motivo,severidad,fecha_creacion)
    select gen_random_uuid(),zona_id,tipo_id,categoria,asignacion_id,%L,creado_por,ubicacion,
      descripcion,motivo,severidad,fecha_creacion from public.ocurrencias where id=%L',
      d->>'olvidada_zona',d->>'registro'),'23503');
  perform pg_temp.rechazar(format('insert into public.anotaciones(ocurrencia_id,zona_id,usuario_id,
    asignacion_id,sesion_id,descripcion,estado_resultante,evento)
    select id,zona_id,creado_por,asignacion_id,%L,''Nota cruzada'',''pendiente'',''seguimiento''
      from public.ocurrencias where id=%L',d->>'olvidada_zona',d->>'registro'),'23503');
end; $$;
-- Simular una sesión real olvidada y vencida SIN cambiar el reloj del servidor.
do $$
declare d jsonb; a uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); t uuid; v_inicio timestamptz;
begin
  select datos into d from pg_temp.contexto_0032;
  select inicio-interval '48 hours' into v_inicio from public.asignaciones_turno where id=(d->>'a')::uuid;
  select id into strict t from public.turnos where vigente and hora_inicio=(v_inicio at time zone 'America/Lima')::time;
  perform pg_temp.comprobar(not exists(
    select 1 from public.asignaciones_turno a
    where (a.operador_id=(d->>'op1')::uuid or a.zona_id=(d->>'z')::uuid)
      and v_inicio<a.fin and a.inicio<v_inicio+interval '8 hours'
  ),'Fixture de cierre tardío sin superposición con otros casos');
  insert into public.asignaciones_turno(id,operador_id,zona_id,turno_id,inicio,fin)
    values(a,(d->>'op1')::uuid,(d->>'z')::uuid,t,v_inicio,v_inicio+interval '8 hours');
  insert into public.sesiones_turno(id,asignacion_id,zona_id,operador_id,ingreso)
    values(s,a,(d->>'z')::uuid,(d->>'op1')::uuid,v_inicio);
  update pg_temp.contexto_0032 set datos=datos||jsonb_build_object('vencida',s);
end; $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select datos->>'op1' from pg_temp.contexto_0032),true);
do $$ declare d jsonb; begin
  select datos into d from pg_temp.contexto_0032;
  perform pg_temp.rechazar(format('select public.cerrar_turno(%L,array[%L]::uuid[])',d->>'vencida',d->>'registro'),'42501');
  perform public.cerrar_turno((d->>'vencida')::uuid);
end; $$;
set local role anon;
select pg_temp.rechazar('select * from public.ocurrencias','42501');
select pg_temp.rechazar('select public.iniciar_turno()','42501');
reset role;
select 'Suite 003.2 completada; ROLLBACK de todos los fixtures' as resultado;
rollback;

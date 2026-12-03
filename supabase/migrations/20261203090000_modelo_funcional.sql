-- Propuesta 003.2. NO aplicar sin revisión y copia de seguridad.
-- Ejecutar completa como postgres. No cambia la migración inicial ni borra evidencia.
begin;
lock table public.perfiles, public.zonas, public.reservorios, public.turnos,
  public.asignaciones_turno, public.tipos_ocurrencia, public.ocurrencias,
  public.anotaciones, public.confirmaciones_cierre, public.relevos_turno in access exclusive mode;

create temp table catalogo_0032 (id uuid primary key, nombre text, categoria text) on commit drop;
insert into catalogo_0032 values
  ('41000000-0000-4000-8000-000000000001', 'Apertura de válvula', 'actividad'),
  ('41000000-0000-4000-8000-000000000002', 'Cierre de válvula', 'actividad'),
  ('41000000-0000-4000-8000-000000000003', 'Operación de reservorio', 'actividad'),
  ('41000000-0000-4000-8000-000000000004', 'Verificación rutinaria', 'actividad'),
  ('41000000-0000-4000-8000-000000000005', 'Otros', 'actividad'),
  ('41000000-0000-4000-8000-000000000006', 'Fuga de agua', 'incidencia'),
  ('41000000-0000-4000-8000-000000000007', 'Falta de agua', 'incidencia'),
  ('41000000-0000-4000-8000-000000000008', 'Problemas de presión', 'incidencia'),
  ('41000000-0000-4000-8000-000000000009', 'Incidencia en reservorio', 'incidencia'),
  ('41000000-0000-4000-8000-000000000010', 'Otros', 'incidencia');

-- Completar SOLO después de revisar cada registro existente y aprobar su clasificación.
-- No se deducen categoría, tipo ni severidad a partir de texto libre.
create temp table conversion_0032 (
  ocurrencia_id uuid primary key,
  tipo_id uuid not null references catalogo_0032(id),
  severidad text check (severidad in ('baja', 'media', 'alta'))
) on commit drop;
-- Ejemplo de formato (NO ejecutar con identificadores inventados):
-- insert into conversion_0032 values ('<registro revisado>', '<tipo nuevo>', '<severidad o NULL>');

do $$
begin
  -- PostgreSQL no admite FK de tabla temporal a permanente; validar aquí
  -- bajo el bloqueo ya adquirido, antes de cualquier DDL persistente.
  if exists (select 1 from conversion_0032 c left join public.ocurrencias o on o.id=c.ocurrencia_id
    where o.id is null) then
    raise exception 'Conversión con ID de ocurrencia inexistente: detenerse';
  end if;
  if exists (select 1 from public.ocurrencias o left join conversion_0032 c on c.ocurrencia_id=o.id
    where c.ocurrencia_id is null) then
    raise exception 'Conversión incompleta: detenerse y revisar categoría/tipo/severidad de cada registro existente';
  end if;
  if exists (select 1 from conversion_0032 c join catalogo_0032 t on t.id=c.tipo_id
    where (t.categoria='incidencia' and c.severidad is null)
      or (t.categoria='actividad' and c.severidad is not null)) then
    raise exception 'Conversión con severidad incompatible';
  end if;
  if exists (select 1 from public.ocurrencias o
    where o.estado in ('solucionada_por_confirmar','cerrada') and
    (select count(*) from public.anotaciones a where a.ocurrencia_id=o.id
      and a.estado_resultante='solucionada_por_confirmar' and a.fecha_hora=o.fecha_solucion) <> 1) then
    raise exception 'Solución histórica sin autoría inequívoca: detenerse, no atribuir al creador ni al confirmante';
  end if;
  if exists (select 1 from public.tipos_ocurrencia where id in (select id from catalogo_0032))
    or exists (select 1 from public.turnos where id in (
      '31000000-0000-4000-8000-000000000001'::uuid,
      '31000000-0000-4000-8000-000000000002'::uuid,
      '31000000-0000-4000-8000-000000000003'::uuid)) then
    raise exception 'Colisión de identificadores 003.2: detenerse sin sobrescribir';
  end if;
end;
$$;

alter table public.perfiles add column codigo_trabajador text unique
  check (codigo_trabajador ~ '^[A-Z][A-Z0-9-]{2,29}$');
alter table public.turnos add column vigente boolean not null default false;
alter table public.turnos add constraint turnos_catalogo_actual check (not vigente or
  (nombre='Mañana' and hora_inicio=time '06:00' and hora_fin=time '14:00') or
  (nombre='Tarde' and hora_inicio=time '14:00' and hora_fin=time '22:00') or
  (nombre='Noche' and hora_inicio=time '22:00' and hora_fin=time '06:00'));
alter table public.turnos drop constraint turnos_nombre_key;
create unique index turnos_nombre_vigente on public.turnos(nombre) where vigente;
insert into public.turnos(id,nombre,hora_inicio,hora_fin,vigente) values
  ('31000000-0000-4000-8000-000000000001','Mañana','06:00','14:00',true),
  ('31000000-0000-4000-8000-000000000002','Tarde','14:00','22:00',true),
  ('31000000-0000-4000-8000-000000000003','Noche','22:00','06:00',true);
alter table public.tipos_ocurrencia add column categoria text check (categoria in ('actividad','incidencia'));
alter table public.tipos_ocurrencia drop constraint tipos_ocurrencia_nombre_key;
alter table public.tipos_ocurrencia add unique (id,categoria);
create unique index tipos_nombre_categoria on public.tipos_ocurrencia(categoria,nombre) where categoria is not null;
insert into public.tipos_ocurrencia(id,nombre,categoria) select id,nombre,categoria from catalogo_0032;

create table public.sesiones_turno (
  id uuid primary key default gen_random_uuid(),
  asignacion_id uuid not null unique,
  zona_id uuid not null,
  operador_id uuid not null,
  ingreso timestamptz not null default clock_timestamp(),
  salida timestamptz,
  -- Momento en que se detectó el vencimiento; NO es una salida real.
  cierre_administrativo timestamptz,
  unique (id,asignacion_id,zona_id,operador_id),
  foreign key (asignacion_id,zona_id,operador_id)
    references public.asignaciones_turno(id,zona_id,operador_id) on delete restrict,
  check (salida >= ingreso),
  check (cierre_administrativo >= ingreso),
  check (salida is null or cierre_administrativo is null)
);
create unique index sesiones_operador_abierto on public.sesiones_turno(operador_id) where salida is null and cierre_administrativo is null;
create unique index sesiones_zona_abierta on public.sesiones_turno(zona_id) where salida is null and cierre_administrativo is null;
create index sesiones_zona_fecha on public.sesiones_turno(zona_id,ingreso desc);

alter table public.ocurrencias
  add column sesion_id uuid,
  add column categoria text,
  add column motivo text,
  add column severidad text check (severidad in ('baja','media','alta')),
  add column finalizado_por uuid references public.perfiles(id) on delete restrict,
  add column fecha_finalizacion timestamptz,
  add column estado_anterior text,
  add column tipo_anterior_id uuid references public.tipos_ocurrencia(id) on delete restrict,
  add column modelo_legacy boolean not null default false;
alter table public.ocurrencias drop constraint ocurrencias_estado_check;
alter table public.ocurrencias drop constraint ocurrencias_check;
update public.ocurrencias o set modelo_legacy=true, estado_anterior=o.estado, tipo_anterior_id=o.tipo_id,
  tipo_id=c.tipo_id, categoria=t.categoria, severidad=c.severidad,
  estado=case when o.estado in ('pendiente','en_atencion') then 'pendiente' else 'finalizada' end,
  fecha_finalizacion=o.fecha_solucion,
  finalizado_por=(select a.usuario_id from public.anotaciones a where a.ocurrencia_id=o.id
    and a.estado_resultante='solucionada_por_confirmar' and a.fecha_hora=o.fecha_solucion)
from conversion_0032 c join catalogo_0032 t on t.id=c.tipo_id where o.id=c.ocurrencia_id;
alter table public.ocurrencias alter column categoria set not null;
alter table public.ocurrencias add constraint ocurrencias_estado_actual check (estado in ('pendiente','finalizada')),
  add constraint ocurrencias_categoria_tipo foreign key(tipo_id,categoria) references public.tipos_ocurrencia(id,categoria),
  add constraint ocurrencias_sesion foreign key(sesion_id,asignacion_id,zona_id,creado_por)
    references public.sesiones_turno(id,asignacion_id,zona_id,operador_id) on delete restrict,
  add constraint ocurrencias_campos_actuales check (modelo_legacy or
    (sesion_id is not null and motivo is not null and length(btrim(motivo)) between 1 and 4000)),
  add constraint ocurrencias_severidad check ((categoria='actividad' and severidad is null)
    or (categoria='incidencia' and severidad is not null)),
  add constraint ocurrencias_finalizacion check (
    (estado='pendiente' and fecha_finalizacion is null and finalizado_por is null)
    or (estado='finalizada' and fecha_finalizacion is not null and finalizado_por is not null
      and fecha_finalizacion >= fecha_creacion));
create index ocurrencias_reportes on public.ocurrencias(categoria,fecha_creacion,zona_id);

alter table public.anotaciones add column sesion_id uuid,
  add column evento text not null default 'seguimiento';
update public.anotaciones set evento='finalizacion' where estado_resultante='solucionada_por_confirmar';
alter table public.anotaciones drop constraint anotaciones_estado_resultante_check;
alter table public.anotaciones add check (estado_resultante in
  ('en_atencion','solucionada_por_confirmar','pendiente','finalizada')),
  add check (evento in ('seguimiento','finalizacion')),
  add foreign key(sesion_id,asignacion_id,zona_id,usuario_id) references public.sesiones_turno(id,asignacion_id,zona_id,operador_id) on delete restrict;

-- Se aplica a NUEVAS programaciones. Las asignaciones históricas no se reescriben.
create function cuaderno_privado.validar_programacion()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_t public.turnos; v_inicio timestamp; v_fin timestamp;
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Se requiere aislamiento READ COMMITTED' using errcode='25001'; end if;
  perform 1 from public.perfiles where id=new.operador_id for update;
  perform 1 from public.zonas where id=new.zona_id for update;
  if not exists (select 1 from public.perfiles where id=new.operador_id and activo and rol='operador')
    or not exists (select 1 from public.zonas where id=new.zona_id and activo) then
    raise exception 'Operador o zona no disponible' using errcode='22023'; end if;
  select * into v_t from public.turnos where id=new.turno_id and vigente;
  v_inicio := new.inicio at time zone 'America/Lima';
  v_fin := new.fin at time zone 'America/Lima';
  if v_t.id is null or v_inicio::time <> v_t.hora_inicio or v_fin::time <> v_t.hora_fin
    or v_fin <> v_inicio + interval '8 hours' then
    raise exception 'Programación fuera del catálogo vigente de ocho horas (America/Lima)' using errcode='22023'; end if;
  if exists (select 1 from public.asignaciones_turno a
    where (a.operador_id=new.operador_id or a.zona_id=new.zona_id)
      and new.inicio < a.fin and a.inicio < new.fin) then
    raise exception 'Programación superpuesta por operador o zona' using errcode='23505'; end if;
  return new;
end;
$$;
create trigger asignaciones_validar before insert on public.asignaciones_turno
for each row execute function cuaderno_privado.validar_programacion();

create function cuaderno_privado.impedir_cambio_historico()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'Historial inmutable: no actualizar ni eliminar' using errcode='42501';
end;
$$;
create trigger asignaciones_inmutables before update or delete on public.asignaciones_turno
for each row execute function cuaderno_privado.impedir_cambio_historico();
create trigger anotaciones_inmutables before update or delete on public.anotaciones
for each row execute function cuaderno_privado.impedir_cambio_historico();
create trigger turnos_inmutables before update or delete on public.turnos
for each row execute function cuaderno_privado.impedir_cambio_historico();
create trigger tipos_inmutables before update or delete on public.tipos_ocurrencia
for each row execute function cuaderno_privado.impedir_cambio_historico();

-- La zona de consulta es la asignada actualmente, o la última zona en la que
-- el operador registró ingreso si ya no tiene una asignación vigente.
create function cuaderno_privado.puede_leer_zona(p_zona uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(cuaderno_privado.rol_actual() in ('tecnico','supervisor') or
    (cuaderno_privado.rol_actual()='operador' and (
      exists(select 1 from public.asignaciones_turno a where a.operador_id=auth.uid()
        and a.zona_id=p_zona and a.inicio <= statement_timestamp() and statement_timestamp()<a.fin)
      or (not exists(select 1 from public.asignaciones_turno a where a.operador_id=auth.uid()
          and a.inicio <= statement_timestamp() and statement_timestamp()<a.fin)
        and p_zona=(select s.zona_id from public.sesiones_turno s where s.operador_id=auth.uid()
          order by s.ingreso desc,s.id desc limit 1))
    )),false);
$$;

create function cuaderno_privado.exigir_sesion(p_sesion uuid, p_vigente boolean default true)
returns public.sesiones_turno language plpgsql security definer set search_path = '' as $$
declare v_s public.sesiones_turno; v_zona uuid; v_ahora timestamptz;
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Se requiere aislamiento READ COMMITTED' using errcode='25001'; end if;
  select zona_id into v_zona from public.sesiones_turno where id=p_sesion and operador_id=auth.uid();
  if v_zona is null then raise exception 'Sesión no autorizada' using errcode='42501'; end if;
  perform 1 from public.zonas where id=v_zona for update;
  select * into v_s from public.sesiones_turno where id=p_sesion for update;
  v_ahora := clock_timestamp();
  if cuaderno_privado.rol_actual() is distinct from 'operador'
    or not exists(select 1 from public.zonas where id=v_zona and activo) then
    raise exception 'Operador o zona no autorizado' using errcode='42501'; end if;
  if v_s.salida is not null or v_s.cierre_administrativo is not null then raise exception 'Turno ya cerrado' using errcode='23505'; end if;
  if p_vigente and not exists(select 1 from public.asignaciones_turno a where a.id=v_s.asignacion_id
    and a.inicio<=v_ahora and v_ahora<a.fin) then
    raise exception 'Asignación fuera de vigencia' using errcode='42501'; end if;
  return v_s;
end;
$$;

create function public.iniciar_turno()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_a public.asignaciones_turno; v_s public.sesiones_turno; v_ahora timestamptz; v_n int;
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Se requiere aislamiento READ COMMITTED' using errcode='25001'; end if;
  perform 1 from public.perfiles where id=auth.uid() for update;
  if cuaderno_privado.rol_actual() is distinct from 'operador' then
    raise exception 'Se requiere operador activo' using errcode='42501'; end if;
  v_ahora := clock_timestamp();
  select count(*) into v_n from public.asignaciones_turno a join public.turnos t on t.id=a.turno_id
    where a.operador_id=auth.uid() and a.inicio<=v_ahora and v_ahora<a.fin and t.vigente;
  if v_n<>1 then raise exception 'Se requiere una asignación vigente única' using errcode='42501'; end if;
  select a.* into strict v_a from public.asignaciones_turno a join public.turnos t on t.id=a.turno_id
    where a.operador_id=auth.uid() and a.inicio<=v_ahora and v_ahora<a.fin and t.vigente;
  -- Mismo orden de zonas para cambios de zona y relevos concurrentes.
  -- No se bloquea el perfil de otro operador: solo zonas y sus sesiones.
  perform 1 from public.zonas z where z.id=v_a.zona_id or z.id in (
    select s.zona_id from public.sesiones_turno s where s.operador_id=auth.uid()
      and s.salida is null and s.cierre_administrativo is null)
    order by z.id for update;
  v_ahora := clock_timestamp();
  if cuaderno_privado.rol_actual() is distinct from 'operador'
    or not exists(select 1 from public.zonas where id=v_a.zona_id and activo)
    or not (v_a.inicio<=v_ahora and v_ahora<v_a.fin) then
    raise exception 'Zona o asignación fuera de vigencia' using errcode='42501'; end if;
  -- Liberar únicamente sesiones vencidas que impiden este ingreso.
  -- Ni los pendientes ni salida se modifican. Un turno aún vigente NO se libera.
  update public.sesiones_turno s set cierre_administrativo=v_ahora
    from public.asignaciones_turno a where a.id=s.asignacion_id and a.fin<=v_ahora
      and s.salida is null and s.cierre_administrativo is null
      and (s.operador_id=auth.uid() or s.zona_id=v_a.zona_id);
  insert into public.sesiones_turno(asignacion_id,zona_id,operador_id,ingreso)
    values(v_a.id,v_a.zona_id,auth.uid(),v_ahora) returning * into v_s;
  return jsonb_build_object('sesion',to_jsonb(v_s),'pendientes',coalesce((
    select jsonb_agg(to_jsonb(o) order by o.fecha_creacion,o.id) from public.ocurrencias o
    where o.zona_id=v_a.zona_id and o.estado='pendiente'),'[]'::jsonb));
end;
$$;

create function cuaderno_privado.finalizar_registro(p_sesion uuid, p_registro uuid, p_descripcion text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_s public.sesiones_turno; v_o public.ocurrencias; v_fecha timestamptz; v_id uuid;
begin
  v_s := cuaderno_privado.exigir_sesion(p_sesion);
  select * into v_o from public.ocurrencias where id=p_registro and zona_id=v_s.zona_id for update;
  if v_o.id is null then raise exception 'Registro de otra zona o inexistente' using errcode='42501'; end if;
  if v_o.estado='finalizada' then raise exception 'Registro ya finalizado' using errcode='23505'; end if;
  v_fecha := clock_timestamp();
  insert into public.anotaciones(ocurrencia_id,zona_id,usuario_id,asignacion_id,sesion_id,
    descripcion,estado_resultante,evento,fecha_hora)
    values(v_o.id,v_s.zona_id,auth.uid(),v_s.asignacion_id,v_s.id,btrim(p_descripcion),'finalizada','finalizacion',v_fecha)
    returning id into v_id;
  update public.ocurrencias set estado='finalizada',finalizado_por=auth.uid(),fecha_finalizacion=v_fecha,
    fecha_solucion=coalesce(fecha_solucion,v_fecha),fecha_cierre=coalesce(fecha_cierre,v_fecha) where id=v_o.id;
  return v_id;
end;
$$;

create function public.registrar_registro(p_sesion uuid, p_tipo uuid, p_ubicacion text,
  p_descripcion text, p_motivo text, p_severidad text default null,
  p_reservorio uuid default null, p_estado text default 'pendiente')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_s public.sesiones_turno; v_cat text; v_id uuid;
begin
  v_s := cuaderno_privado.exigir_sesion(p_sesion);
  if p_estado is null or p_estado not in ('pendiente','finalizada') then
    raise exception 'Estado no válido' using errcode='22023'; end if;
  select categoria into v_cat from public.tipos_ocurrencia where id=p_tipo and activo and categoria is not null;
  if v_cat is null or (v_cat='actividad' and p_severidad is not null)
    or (v_cat='incidencia' and (p_severidad is null or p_severidad not in ('baja','media','alta'))) then
    raise exception 'Tipo o severidad no válido' using errcode='22023'; end if;
  if p_reservorio is not null and not exists(select 1 from public.reservorios
    where id=p_reservorio and zona_id=v_s.zona_id and activo) then
    raise exception 'Reservorio de otra zona o inactivo' using errcode='22023'; end if;
  insert into public.ocurrencias(zona_id,reservorio_id,tipo_id,categoria,asignacion_id,sesion_id,
    creado_por,ubicacion,descripcion,motivo,severidad,fecha_creacion)
    values(v_s.zona_id,p_reservorio,p_tipo,v_cat,v_s.asignacion_id,v_s.id,auth.uid(),
      btrim(p_ubicacion),btrim(p_descripcion),btrim(p_motivo),p_severidad,clock_timestamp()) returning id into v_id;
  if p_estado='finalizada' then perform cuaderno_privado.finalizar_registro(p_sesion,v_id,p_motivo); end if;
  return v_id;
end;
$$;

create function public.actualizar_registro(p_sesion uuid, p_registro uuid, p_descripcion text, p_finalizar boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_s public.sesiones_turno; v_o public.ocurrencias; v_id uuid;
begin
  if p_finalizar is null then raise exception 'Indicar acción' using errcode='22023'; end if;
  if p_finalizar then return cuaderno_privado.finalizar_registro(p_sesion,p_registro,p_descripcion); end if;
  v_s := cuaderno_privado.exigir_sesion(p_sesion);
  select * into v_o from public.ocurrencias where id=p_registro and zona_id=v_s.zona_id for update;
  if v_o.id is null then raise exception 'Registro de otra zona o inexistente' using errcode='42501'; end if;
  if v_o.estado='finalizada' then raise exception 'Registro ya finalizado' using errcode='23505'; end if;
  insert into public.anotaciones(ocurrencia_id,zona_id,usuario_id,asignacion_id,sesion_id,
    descripcion,estado_resultante,evento,fecha_hora)
    values(v_o.id,v_s.zona_id,auth.uid(),v_s.asignacion_id,v_s.id,btrim(p_descripcion),
      'pendiente','seguimiento',clock_timestamp()) returning id into v_id;
  return v_id;
end;
$$;

create function public.cerrar_turno(p_sesion uuid, p_finalizar uuid[] default '{}')
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_s public.sesiones_turno; v_id uuid; v_fecha timestamptz;
begin
  v_s := cuaderno_privado.exigir_sesion(p_sesion,false);
  if p_finalizar is null or array_position(p_finalizar,null) is not null
    or cardinality(p_finalizar)<>(select count(distinct x) from unnest(p_finalizar) x) then
    raise exception 'Selección duplicada o nula' using errcode='22023'; end if;
  if exists(select 1 from unnest(p_finalizar) x where not exists(
    select 1 from public.ocurrencias o where o.id=x and o.zona_id=v_s.zona_id)) then
    raise exception 'Selección contiene registros de otra zona o inexistentes' using errcode='42501'; end if;
  -- Solo se finalizan selecciones explícitas; pendientes omitidos conservan estado.
  for v_id in select id from public.ocurrencias where id=any(p_finalizar) and estado='pendiente' order by id loop
    perform cuaderno_privado.finalizar_registro(p_sesion,v_id,'Finalizada al cierre de turno');
  end loop;
  v_fecha := clock_timestamp();
  update public.sesiones_turno set salida=v_fecha where id=v_s.id;
  return v_fecha;
end;
$$;

-- Retirar capacidad de escritura del modelo anterior, sin eliminar funciones/evidencia.
revoke all on function public.registrar_ocurrencia(uuid,uuid,text,text,uuid) from public,anon,authenticated;
revoke all on function public.registrar_anotacion(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.registrar_solucion(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.confirmar_cierre(uuid) from public,anon,authenticated;
revoke all on function public.entregar_relevo(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.recibir_relevo(uuid) from public,anon,authenticated;

alter policy ocurrencias_lectura on public.ocurrencias using (cuaderno_privado.puede_leer_zona(zona_id));
alter policy anotaciones_lectura on public.anotaciones using (cuaderno_privado.puede_leer_zona(zona_id));
alter policy relevos_turno_lectura on public.relevos_turno using (cuaderno_privado.puede_leer_zona(zona_id));
alter policy confirmaciones_cierre_lectura on public.confirmaciones_cierre using (exists(
  select 1 from public.ocurrencias o where o.id=ocurrencia_id));
alter policy asignaciones_turno_lectura on public.asignaciones_turno using (
  cuaderno_privado.puede_leer_zona(zona_id));
alter policy zonas_lectura on public.zonas using (cuaderno_privado.puede_leer_zona(id));
alter policy reservorios_lectura on public.reservorios using (cuaderno_privado.puede_leer_zona(zona_id));
alter policy perfiles_lectura on public.perfiles using (
  (select cuaderno_privado.rol_actual()) is not null and (
    id=(select auth.uid()) or (select cuaderno_privado.rol_actual()) in ('tecnico','supervisor')
    or exists(select 1 from public.asignaciones_turno a where a.operador_id=perfiles.id)));
alter table public.sesiones_turno enable row level security;
create policy sesiones_turno_lectura on public.sesiones_turno for select to authenticated
  using (cuaderno_privado.puede_leer_zona(zona_id));
revoke all on public.sesiones_turno from public,anon,authenticated;
grant select on public.sesiones_turno to authenticated;

create view public.reporte_registros with (security_invoker = true) as
select o.*, a.turno_id, a.inicio as inicio_programado, a.fin as fin_programado,
  s.ingreso, s.salida, t.nombre as tipo_nombre,
  to_char(o.fecha_creacion at time zone 'America/Lima','HH24:MI') as hora_lima,
  date_trunc('month',o.fecha_creacion at time zone 'America/Lima')::date as mes,
  extract(epoch from (o.fecha_finalizacion-o.fecha_creacion)) as resolucion_segundos
from public.ocurrencias o join public.asignaciones_turno a on a.id=o.asignacion_id
join public.tipos_ocurrencia t on t.id=o.tipo_id left join public.sesiones_turno s on s.id=o.sesion_id;

create view public.cuaderno_eventos with (security_invoker = true) as
select s.id,'inicio_turno'::text as evento,s.ingreso as fecha_hora,s.zona_id,s.operador_id,a.turno_id,
  null::uuid as registro_id,null::text as categoria,null::uuid as tipo_id,
  null::text as estado_historico,null::text as estado_actual,
  null::text as severidad,'Inicio de turno'::text as descripcion,
  to_char(s.ingreso at time zone 'America/Lima','HH24:MI') as hora_lima
from public.sesiones_turno s join public.asignaciones_turno a on a.id=s.asignacion_id
union all
select o.id,o.categoria,o.fecha_creacion,o.zona_id,o.creado_por,a.turno_id,o.id,o.categoria,
  o.tipo_id,'pendiente',o.estado,o.severidad,o.descripcion,to_char(o.fecha_creacion at time zone 'America/Lima','HH24:MI')
from public.ocurrencias o join public.asignaciones_turno a on a.id=o.asignacion_id
union all
select n.id,n.evento,n.fecha_hora,n.zona_id,n.usuario_id,a.turno_id,o.id,o.categoria,o.tipo_id,
  n.estado_resultante,o.estado,o.severidad,n.descripcion,to_char(n.fecha_hora at time zone 'America/Lima','HH24:MI')
from public.anotaciones n join public.ocurrencias o on o.id=n.ocurrencia_id
join public.asignaciones_turno a on a.id=n.asignacion_id
union all
select s.id,'cierre_turno',s.salida,s.zona_id,s.operador_id,a.turno_id,null,null,null,null,null,null,
  'Cierre de turno',to_char(s.salida at time zone 'America/Lima','HH24:MI')
from public.sesiones_turno s join public.asignaciones_turno a on a.id=s.asignacion_id where s.salida is not null
union all
select s.id,'cierre_administrativo',s.cierre_administrativo,s.zona_id,s.operador_id,a.turno_id,
  null,null,null,null,null,null,'Sesión vencida; salida real no registrada',
  to_char(s.cierre_administrativo at time zone 'America/Lima','HH24:MI')
from public.sesiones_turno s join public.asignaciones_turno a on a.id=s.asignacion_id
where s.cierre_administrativo is not null;

create function public.consultar_turno()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with actual as (select s.* from public.sesiones_turno s
    where s.operador_id=auth.uid() and s.salida is null and s.cierre_administrativo is null)
  select jsonb_build_object('sesion',(select to_jsonb(s) from actual s),
    'registros',coalesce((select jsonb_agg(to_jsonb(o) order by o.fecha_creacion,o.id)
      from public.ocurrencias o join actual s on s.zona_id=o.zona_id
      where o.sesion_id=s.id or o.estado='pendiente'
        or exists(select 1 from public.anotaciones n where n.ocurrencia_id=o.id and n.sesion_id=s.id)),'[]'::jsonb));
$$;

-- Filtro común para cuaderno y reportes; estado siempre significa estado ACTUAL.
create function cuaderno_privado.cumple_filtros(p_f jsonb, p_fecha timestamptz, p_hora text,
  p_zona uuid,p_operador uuid,p_turno uuid,p_categoria text,p_tipo uuid,p_estado text,p_severidad text)
returns boolean language sql immutable security invoker set search_path = '' as $$
  select (not p_f?'desde' or p_fecha>=((p_f->>'desde')::date::timestamp at time zone 'America/Lima'))
    and (not p_f?'hasta' or p_fecha<(((p_f->>'hasta')::date+1)::timestamp at time zone 'America/Lima'))
    and (not p_f?'zona' or p_zona=(p_f->>'zona')::uuid)
    and (not p_f?'operador' or p_operador=(p_f->>'operador')::uuid)
    and (not p_f?'turno' or p_turno=(p_f->>'turno')::uuid)
    and (not p_f?'categoria' or p_categoria=p_f->>'categoria')
    and (not p_f?'tipo' or p_tipo=(p_f->>'tipo')::uuid)
    and (not p_f?'estado' or p_estado=p_f->>'estado')
    and (not p_f?'severidad' or p_severidad=p_f->>'severidad')
    and (case when p_f?'hora_desde' and p_f?'hora_hasta' and p_f->>'hora_desde'>p_f->>'hora_hasta'
      then p_hora>=p_f->>'hora_desde' or p_hora<=p_f->>'hora_hasta'
      else (not p_f?'hora_desde' or p_hora>=p_f->>'hora_desde')
        and (not p_f?'hora_hasta' or p_hora<=p_f->>'hora_hasta') end);
$$;

create function public.consultar_registros(p_filtros jsonb default '{}',p_limite int default 100,p_offset int default 0)
returns setof public.reporte_registros language sql stable security invoker set search_path = '' as $$
  select r.* from public.reporte_registros r where cuaderno_privado.cumple_filtros(p_filtros,
    r.fecha_creacion,r.hora_lima,r.zona_id,r.creado_por,r.turno_id,r.categoria,r.tipo_id,r.estado,r.severidad)
  order by r.fecha_creacion,r.id limit greatest(1,least(p_limite,500)) offset greatest(p_offset,0);
$$;
create function public.consultar_cuaderno(p_filtros jsonb default '{}',p_limite int default 100,p_offset int default 0)
returns setof public.cuaderno_eventos language sql stable security invoker set search_path = '' as $$
  select e.* from public.cuaderno_eventos e where cuaderno_privado.cumple_filtros(p_filtros,
    e.fecha_hora,e.hora_lima,e.zona_id,e.operador_id,e.turno_id,e.categoria,e.tipo_id,e.estado_actual,e.severidad)
  order by e.fecha_hora,e.evento,e.id limit greatest(1,least(p_limite,500)) offset greatest(p_offset,0);
$$;
create function public.resumen_registros(p_filtros jsonb default '{}')
returns jsonb language sql stable security invoker set search_path = '' as $$
  with base as materialized (select r.* from public.reporte_registros r
    where cuaderno_privado.cumple_filtros(p_filtros,r.fecha_creacion,r.hora_lima,r.zona_id,
      r.creado_por,r.turno_id,r.categoria,r.tipo_id,r.estado,r.severidad)),
  grupos as (
    select 'incidencias_zona' as dimension,zona_id::text as clave,count(*) as total from base where categoria='incidencia' group by zona_id
    union all select 'incidencias_tipo',tipo_id::text,count(*) from base where categoria='incidencia' group by tipo_id
    union all select 'incidencias_severidad',severidad,count(*) from base where categoria='incidencia' group by severidad
    union all select 'incidencias_mes',mes::text,count(*) from base where categoria='incidencia' group by mes
    union all select 'actividades_operador',creado_por::text,count(*) from base where categoria='actividad' group by creado_por
    union all select 'actividades_tipo',tipo_id::text,count(*) from base where categoria='actividad' group by tipo_id
    union all select 'pendientes_zona',zona_id::text,count(*) from base where estado='pendiente' group by zona_id)
  select jsonb_build_object('total',count(*),'actividades',count(*) filter(where categoria='actividad'),
    'incidencias',count(*) filter(where categoria='incidencia'),'pendientes',count(*) filter(where estado='pendiente'),
    'finalizadas',count(*) filter(where estado='finalizada'),
    'resolucion_promedio_segundos',avg(resolucion_segundos) filter(where categoria='incidencia' and estado='finalizada'),
    'grupos',coalesce((select jsonb_agg(to_jsonb(g) order by dimension,clave) from grupos g),'[]'::jsonb)) from base;
$$;

revoke all on public.reporte_registros, public.cuaderno_eventos from public,anon,authenticated;
grant select on public.reporte_registros, public.cuaderno_eventos to authenticated;
revoke all on function cuaderno_privado.validar_programacion() from public,anon,authenticated;
revoke all on function cuaderno_privado.impedir_cambio_historico() from public,anon,authenticated;
revoke all on function cuaderno_privado.puede_leer_zona(uuid) from public,anon,authenticated;
grant execute on function cuaderno_privado.puede_leer_zona(uuid) to authenticated;
revoke all on function cuaderno_privado.exigir_sesion(uuid,boolean) from public,anon,authenticated;
revoke all on function cuaderno_privado.finalizar_registro(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.iniciar_turno() from public,anon,authenticated;
revoke all on function public.registrar_registro(uuid,uuid,text,text,text,text,uuid,text) from public,anon,authenticated;
revoke all on function public.actualizar_registro(uuid,uuid,text,boolean) from public,anon,authenticated;
revoke all on function public.cerrar_turno(uuid,uuid[]) from public,anon,authenticated;
revoke all on function cuaderno_privado.cumple_filtros(jsonb,timestamptz,text,uuid,uuid,uuid,text,uuid,text,text) from public,anon,authenticated;
revoke all on function public.consultar_registros(jsonb,int,int) from public,anon,authenticated;
revoke all on function public.consultar_cuaderno(jsonb,int,int) from public,anon,authenticated;
revoke all on function public.consultar_turno() from public,anon,authenticated;
revoke all on function public.resumen_registros(jsonb) from public,anon,authenticated;
grant execute on function public.iniciar_turno(), public.registrar_registro(uuid,uuid,text,text,text,text,uuid,text),
  public.actualizar_registro(uuid,uuid,text,boolean), public.cerrar_turno(uuid,uuid[]),
  public.consultar_turno(), public.consultar_registros(jsonb,int,int), public.consultar_cuaderno(jsonb,int,int), public.resumen_registros(jsonb),
  cuaderno_privado.cumple_filtros(jsonb,timestamptz,text,uuid,uuid,uuid,text,uuid,text,text) to authenticated;
commit;

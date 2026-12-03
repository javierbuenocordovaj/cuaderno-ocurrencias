-- Initial schema. Apply once, as postgres, after checking the target project.
-- No existing objects are replaced. A name collision aborts the transaction.
begin;

create schema cuaderno_privado;
revoke all on schema cuaderno_privado from public, anon, authenticated;
grant usage on schema cuaderno_privado to authenticated;

create table public.perfiles (
  id uuid primary key references auth.users(id) on delete restrict,
  nombre_completo text not null check (length(btrim(nombre_completo)) between 1 and 150),
  rol text not null check (rol in ('operador', 'tecnico', 'supervisor')),
  activo boolean not null default true
);
create table public.zonas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique check (length(btrim(nombre)) between 1 and 100),
  descripcion text not null default '',
  activo boolean not null default true
);
create table public.reservorios (
  id uuid primary key default gen_random_uuid(),
  zona_id uuid not null references public.zonas(id) on delete restrict,
  nombre text not null check (length(btrim(nombre)) between 1 and 100),
  activo boolean not null default true,
  unique (zona_id, nombre),
  unique (id, zona_id)
);
create table public.turnos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  hora_inicio time not null,
  hora_fin time not null,
  check (hora_inicio <> hora_fin)
);
create table public.asignaciones_turno (
  id uuid primary key default gen_random_uuid(),
  operador_id uuid not null references public.perfiles(id) on delete restrict,
  zona_id uuid not null references public.zonas(id) on delete restrict,
  turno_id uuid not null references public.turnos(id) on delete restrict,
  inicio timestamptz not null,
  fin timestamptz not null,
  check (fin > inicio),
  unique (operador_id, zona_id, turno_id, inicio),
  unique (id, zona_id),
  unique (id, zona_id, operador_id)
);
create table public.tipos_ocurrencia (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  descripcion text not null default '',
  activo boolean not null default true
);
create table public.ocurrencias (
  id uuid primary key default gen_random_uuid(),
  zona_id uuid not null references public.zonas(id) on delete restrict,
  reservorio_id uuid,
  tipo_id uuid not null references public.tipos_ocurrencia(id) on delete restrict,
  asignacion_id uuid not null,
  creado_por uuid not null references public.perfiles(id) on delete restrict,
  ubicacion text not null check (length(btrim(ubicacion)) between 1 and 300),
  descripcion text not null check (length(btrim(descripcion)) between 1 and 4000),
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'en_atencion', 'solucionada_por_confirmar', 'cerrada')),
  fecha_creacion timestamptz not null default clock_timestamp(),
  fecha_solucion timestamptz,
  fecha_cierre timestamptz,
  unique (id, zona_id),
  foreign key (reservorio_id, zona_id) references public.reservorios(id, zona_id) on delete restrict,
  foreign key (asignacion_id, zona_id, creado_por)
    references public.asignaciones_turno(id, zona_id, operador_id) on delete restrict,
  check ((estado in ('pendiente', 'en_atencion') and fecha_solucion is null and fecha_cierre is null)
    or (estado = 'solucionada_por_confirmar' and fecha_solucion is not null and fecha_cierre is null)
    or (estado = 'cerrada' and fecha_solucion is not null and fecha_cierre is not null)),
  check (fecha_solucion >= fecha_creacion),
  check (fecha_cierre >= fecha_solucion)
);
create table public.anotaciones (
  id uuid primary key default gen_random_uuid(),
  ocurrencia_id uuid not null,
  zona_id uuid not null,
  usuario_id uuid not null references public.perfiles(id) on delete restrict,
  asignacion_id uuid not null,
  descripcion text not null check (length(btrim(descripcion)) between 1 and 4000),
  estado_resultante text not null
    check (estado_resultante in ('en_atencion', 'solucionada_por_confirmar')),
  fecha_hora timestamptz not null default clock_timestamp(),
  foreign key (ocurrencia_id, zona_id) references public.ocurrencias(id, zona_id) on delete restrict,
  foreign key (asignacion_id, zona_id, usuario_id)
    references public.asignaciones_turno(id, zona_id, operador_id) on delete restrict
);
create table public.confirmaciones_cierre (
  id uuid primary key default gen_random_uuid(),
  ocurrencia_id uuid not null references public.ocurrencias(id) on delete restrict,
  usuario_id uuid not null references public.perfiles(id) on delete restrict,
  rol_confirmante text not null check (rol_confirmante in ('tecnico', 'supervisor')),
  fecha_hora timestamptz not null default clock_timestamp(),
  unique (ocurrencia_id, rol_confirmante)
);
create table public.relevos_turno (
  id uuid primary key default gen_random_uuid(),
  zona_id uuid not null references public.zonas(id) on delete restrict,
  asignacion_saliente_id uuid not null unique,
  asignacion_entrante_id uuid not null unique,
  fecha_entrega timestamptz not null,
  fecha_corte timestamptz not null,
  fecha_recepcion timestamptz,
  observaciones text not null default '' check (length(observaciones) <= 4000),
  contenido jsonb not null check (jsonb_typeof(contenido) = 'array'),
  foreign key (asignacion_saliente_id, zona_id) references public.asignaciones_turno(id, zona_id) on delete restrict,
  foreign key (asignacion_entrante_id, zona_id) references public.asignaciones_turno(id, zona_id) on delete restrict,
  check (asignacion_saliente_id <> asignacion_entrante_id),
  check (fecha_corte = fecha_entrega),
  check (fecha_recepcion >= fecha_entrega)
);

-- Minimal indexes for zone dashboards, chronological history and FK lookups.
create index reservorios_zona_idx on public.reservorios(zona_id);
create index asignaciones_operador_vigencia_idx on public.asignaciones_turno(operador_id, inicio, fin);
create index asignaciones_zona_idx on public.asignaciones_turno(zona_id);
create index asignaciones_turno_idx on public.asignaciones_turno(turno_id);
create index ocurrencias_zona_estado_fecha_idx on public.ocurrencias(zona_id, estado, fecha_creacion desc);
create index ocurrencias_tipo_idx on public.ocurrencias(tipo_id);
create index ocurrencias_reservorio_idx on public.ocurrencias(reservorio_id, zona_id);
create index ocurrencias_asignacion_idx on public.ocurrencias(asignacion_id, zona_id, creado_por);
create index ocurrencias_creador_idx on public.ocurrencias(creado_por);
create index anotaciones_historial_idx on public.anotaciones(ocurrencia_id, fecha_hora, id);
create index anotaciones_asignacion_idx on public.anotaciones(asignacion_id, zona_id, usuario_id);
create index anotaciones_usuario_idx on public.anotaciones(usuario_id);
create index confirmaciones_usuario_idx on public.confirmaciones_cierre(usuario_id);
create index relevos_zona_fecha_idx on public.relevos_turno(zona_id, fecha_entrega desc);

create function cuaderno_privado.rol_actual()
returns text language sql stable security definer set search_path = '' as $$
  select p.rol from public.perfiles p where p.id = (select auth.uid()) and p.activo;
$$;

-- Read helper avoids recursive RLS on assignments; only returns the caller's current zones.
create function cuaderno_privado.zonas_operador_vigentes()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select distinct a.zona_id from public.asignaciones_turno a
  join public.zonas z on z.id = a.zona_id
  where a.operador_id = (select auth.uid()) and z.activo
    and (select cuaderno_privado.rol_actual()) = 'operador'
    and a.inicio <= statement_timestamp() and statement_timestamp() < a.fin;
$$;

-- All operational writes take the zone lock BEFORE sampling their event time.
-- This also orders concurrent snapshots, annotations, solutions and confirmations.
create function cuaderno_privado.exigir_asignacion(p_asignacion uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_zona uuid; v_ahora timestamptz;
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Se requiere aislamiento READ COMMITTED' using errcode = '25001'; end if;
  select a.zona_id into v_zona from public.asignaciones_turno a where a.id = p_asignacion;
  if v_zona is null then raise exception 'Asignación inexistente' using errcode = '22023'; end if;
  perform 1 from public.zonas z where z.id = v_zona for update;
  v_ahora := clock_timestamp();
  if cuaderno_privado.rol_actual() is distinct from 'operador' or not exists (
    select 1 from public.asignaciones_turno a join public.zonas z on z.id = a.zona_id
    where a.id = p_asignacion and a.operador_id = auth.uid() and z.activo
      and a.inicio <= v_ahora and v_ahora < a.fin
  ) then raise exception 'Se requiere operador activo con asignación vigente' using errcode = '42501'; end if;
  return v_zona;
end;
$$;

create function cuaderno_privado.bloquear_ocurrencia(p_ocurrencia uuid)
returns public.ocurrencias language plpgsql security definer set search_path = '' as $$
declare v_fila public.ocurrencias; v_zona uuid;
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Se requiere aislamiento READ COMMITTED' using errcode = '25001'; end if;
  select zona_id into v_zona from public.ocurrencias where id = p_ocurrencia;
  if v_zona is null then raise exception 'Ocurrencia inexistente' using errcode = '22023'; end if;
  perform 1 from public.zonas where id = v_zona for update;
  select * into v_fila from public.ocurrencias where id = p_ocurrencia for update;
  return v_fila;
end;
$$;

create function public.registrar_ocurrencia(
  p_asignacion uuid, p_tipo uuid, p_ubicacion text, p_descripcion text, p_reservorio uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_zona uuid; v_id uuid;
begin
  v_zona := cuaderno_privado.exigir_asignacion(p_asignacion);
  if not exists (select 1 from public.tipos_ocurrencia where id = p_tipo and activo) then
    raise exception 'Tipo de ocurrencia no disponible' using errcode = '22023'; end if;
  if p_reservorio is not null and not exists (
    select 1 from public.reservorios where id = p_reservorio and zona_id = v_zona and activo
  ) then raise exception 'Reservorio no disponible en la zona' using errcode = '22023'; end if;
  insert into public.ocurrencias(zona_id, reservorio_id, tipo_id, asignacion_id, creado_por, ubicacion, descripcion)
    values (v_zona, p_reservorio, p_tipo, p_asignacion, auth.uid(), btrim(p_ubicacion), btrim(p_descripcion))
    returning id into v_id;
  return v_id;
end;
$$;

create function public.registrar_anotacion(p_ocurrencia uuid, p_asignacion uuid, p_descripcion text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_fila public.ocurrencias; v_id uuid; v_zona uuid; v_fecha timestamptz;
begin
  v_fila := cuaderno_privado.bloquear_ocurrencia(p_ocurrencia);
  -- Reject a mismatched zone BEFORE taking a second zone lock.
  if not exists (select 1 from public.asignaciones_turno where id = p_asignacion and zona_id = v_fila.zona_id) then
    raise exception 'Asignación de otra zona' using errcode = '42501'; end if;
  v_zona := cuaderno_privado.exigir_asignacion(p_asignacion);
  if v_fila.estado not in ('pendiente', 'en_atencion') then
    raise exception 'La ocurrencia ya tiene solución' using errcode = '22023'; end if;
  v_fecha := clock_timestamp();
  insert into public.anotaciones(ocurrencia_id, zona_id, usuario_id, asignacion_id, descripcion, estado_resultante, fecha_hora)
    values (p_ocurrencia, v_zona, auth.uid(), p_asignacion, btrim(p_descripcion), 'en_atencion', v_fecha)
    returning id into v_id;
  update public.ocurrencias set estado = 'en_atencion' where id = p_ocurrencia;
  return v_id;
end;
$$;

create function public.registrar_solucion(p_ocurrencia uuid, p_asignacion uuid, p_descripcion text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_fila public.ocurrencias; v_id uuid; v_zona uuid; v_fecha timestamptz;
begin
  v_fila := cuaderno_privado.bloquear_ocurrencia(p_ocurrencia);
  if not exists (select 1 from public.asignaciones_turno where id = p_asignacion and zona_id = v_fila.zona_id) then
    raise exception 'Asignación de otra zona' using errcode = '42501'; end if;
  v_zona := cuaderno_privado.exigir_asignacion(p_asignacion);
  if v_fila.estado not in ('pendiente', 'en_atencion') then
    raise exception 'La ocurrencia ya tiene solución' using errcode = '22023'; end if;
  v_fecha := clock_timestamp();
  insert into public.anotaciones(ocurrencia_id, zona_id, usuario_id, asignacion_id, descripcion, estado_resultante, fecha_hora)
    values (p_ocurrencia, v_zona, auth.uid(), p_asignacion, btrim(p_descripcion), 'solucionada_por_confirmar', v_fecha)
    returning id into v_id;
  update public.ocurrencias set estado = 'solucionada_por_confirmar', fecha_solucion = v_fecha where id = p_ocurrencia;
  return v_id;
end;
$$;

create function public.confirmar_cierre(p_ocurrencia uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_fila public.ocurrencias; v_rol text; v_fecha timestamptz;
begin
  v_rol := cuaderno_privado.rol_actual();
  if v_rol is null or v_rol not in ('tecnico', 'supervisor') then
    raise exception 'Se requiere técnico o supervisor activo' using errcode = '42501'; end if;
  v_fila := cuaderno_privado.bloquear_ocurrencia(p_ocurrencia);
  if v_fila.estado <> 'solucionada_por_confirmar' then
    raise exception 'La ocurrencia no espera confirmaciones' using errcode = '22023'; end if;
  v_fecha := clock_timestamp();
  insert into public.confirmaciones_cierre(ocurrencia_id, usuario_id, rol_confirmante, fecha_hora)
    values (p_ocurrencia, auth.uid(), v_rol, v_fecha);
  if (select count(*) from public.confirmaciones_cierre where ocurrencia_id = p_ocurrencia) = 2 then
    update public.ocurrencias set estado = 'cerrada', fecha_cierre = v_fecha where id = p_ocurrencia;
    return 'cerrada';
  end if;
  return 'solucionada_por_confirmar';
end;
$$;

create function public.entregar_relevo(p_saliente uuid, p_entrante uuid, p_observaciones text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_zona uuid; v_s public.asignaciones_turno; v_e public.asignaciones_turno;
  v_fecha timestamptz; v_contenido jsonb; v_id uuid;
begin
  v_zona := cuaderno_privado.exigir_asignacion(p_saliente);
  select * into v_s from public.asignaciones_turno where id = p_saliente;
  select * into v_e from public.asignaciones_turno where id = p_entrante;
  if v_e.id is null or v_e.zona_id <> v_zona or v_e.operador_id = v_s.operador_id
    or v_e.turno_id = v_s.turno_id or v_e.inicio <= v_s.inicio or v_e.fin <= v_s.fin or v_e.inicio > v_s.fin
    or not exists (select 1 from public.perfiles where id = v_e.operador_id and activo and rol = 'operador') then
    raise exception 'El relevo requiere otro operador de la misma zona en un turno consecutivo' using errcode = '22023'; end if;
  -- Do not skip an intermediate assignment or arbitrarily break simultaneous starts.
  if v_e.inicio is distinct from (select min(a.inicio) from public.asignaciones_turno a
      where a.zona_id = v_zona and a.inicio > v_s.inicio)
    or (select count(*) from public.asignaciones_turno a
      where a.zona_id = v_zona and a.inicio = v_e.inicio) <> 1 then
    raise exception 'La asignación entrante no es la consecutiva única de la zona' using errcode = '22023'; end if;
  v_fecha := clock_timestamp();
  -- Snapshot all delivered zone information, not just mutable IDs or a timestamp.
  select coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object(
    'anotaciones', coalesce((select jsonb_agg(to_jsonb(a) order by a.fecha_hora, a.id)
      from public.anotaciones a where a.ocurrencia_id = o.id), '[]'::jsonb),
    'confirmaciones', coalesce((select jsonb_agg(to_jsonb(c) order by c.fecha_hora, c.id)
      from public.confirmaciones_cierre c where c.ocurrencia_id = o.id), '[]'::jsonb)
  ) order by o.fecha_creacion, o.id), '[]'::jsonb) into v_contenido
  from public.ocurrencias o where o.zona_id = v_zona;
  insert into public.relevos_turno(zona_id, asignacion_saliente_id, asignacion_entrante_id,
    fecha_entrega, fecha_corte, observaciones, contenido)
  values (v_zona, p_saliente, p_entrante, v_fecha, v_fecha, btrim(p_observaciones), v_contenido) returning id into v_id;
  return v_id;
end;
$$;

create function public.recibir_relevo(p_relevo uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_r public.relevos_turno; v_zona uuid; v_fecha timestamptz;
begin
  select zona_id into v_zona from public.relevos_turno where id = p_relevo;
  if v_zona is null then raise exception 'Relevo inexistente' using errcode = '22023'; end if;
  perform 1 from public.zonas where id = v_zona for update;
  select * into v_r from public.relevos_turno where id = p_relevo for update;
  perform cuaderno_privado.exigir_asignacion(v_r.asignacion_entrante_id);
  if v_r.fecha_recepcion is not null then
    raise exception 'El relevo ya fue recibido' using errcode = '23505'; end if;
  v_fecha := clock_timestamp();
  update public.relevos_turno set fecha_recepcion = v_fecha where id = p_relevo;
  return v_fecha;
end;
$$;

-- SELECT is the only direct application table privilege. No write/delete policies.
revoke all on public.perfiles, public.zonas, public.reservorios, public.turnos,
  public.asignaciones_turno, public.tipos_ocurrencia, public.ocurrencias,
  public.anotaciones, public.confirmaciones_cierre, public.relevos_turno from public, anon, authenticated;
grant select on public.perfiles, public.zonas, public.reservorios, public.turnos,
  public.asignaciones_turno, public.tipos_ocurrencia, public.ocurrencias,
  public.anotaciones, public.confirmaciones_cierre, public.relevos_turno to authenticated;

alter table public.perfiles enable row level security;
alter table public.zonas enable row level security;
alter table public.reservorios enable row level security;
alter table public.turnos enable row level security;
alter table public.asignaciones_turno enable row level security;
alter table public.tipos_ocurrencia enable row level security;
alter table public.ocurrencias enable row level security;
alter table public.anotaciones enable row level security;
alter table public.confirmaciones_cierre enable row level security;
alter table public.relevos_turno enable row level security;

create policy perfiles_lectura on public.perfiles for select to authenticated
  using ((select cuaderno_privado.rol_actual()) is not null);
create policy zonas_lectura on public.zonas for select to authenticated
  using ((select cuaderno_privado.rol_actual()) is not null);
create policy reservorios_lectura on public.reservorios for select to authenticated
  using ((select cuaderno_privado.rol_actual()) is not null);
create policy turnos_lectura on public.turnos for select to authenticated
  using ((select cuaderno_privado.rol_actual()) is not null);
create policy asignaciones_turno_lectura on public.asignaciones_turno for select to authenticated
  using ((select cuaderno_privado.rol_actual()) in ('tecnico', 'supervisor')
    or ((select cuaderno_privado.rol_actual()) = 'operador' and (
      operador_id = (select auth.uid())
      or (fin > statement_timestamp() and zona_id in (select cuaderno_privado.zonas_operador_vigentes()))
    )));
create policy tipos_ocurrencia_lectura on public.tipos_ocurrencia for select to authenticated
  using ((select cuaderno_privado.rol_actual()) is not null);
create policy ocurrencias_lectura on public.ocurrencias for select to authenticated
  using ((select cuaderno_privado.rol_actual()) is not null);
create policy anotaciones_lectura on public.anotaciones for select to authenticated
  using ((select cuaderno_privado.rol_actual()) is not null);
create policy confirmaciones_cierre_lectura on public.confirmaciones_cierre for select to authenticated
  using ((select cuaderno_privado.rol_actual()) is not null);
create policy relevos_turno_lectura on public.relevos_turno for select to authenticated
  using ((select cuaderno_privado.rol_actual()) is not null);

revoke all on function cuaderno_privado.rol_actual() from public, anon, authenticated;
grant execute on function cuaderno_privado.rol_actual() to authenticated;
revoke all on function cuaderno_privado.zonas_operador_vigentes() from public, anon, authenticated;
grant execute on function cuaderno_privado.zonas_operador_vigentes() to authenticated;
revoke all on function cuaderno_privado.exigir_asignacion(uuid) from public, anon, authenticated;
revoke all on function cuaderno_privado.bloquear_ocurrencia(uuid) from public, anon, authenticated;
revoke all on function public.registrar_ocurrencia(uuid, uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.registrar_ocurrencia(uuid, uuid, text, text, uuid) to authenticated;
revoke all on function public.registrar_anotacion(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.registrar_anotacion(uuid, uuid, text) to authenticated;
revoke all on function public.registrar_solucion(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.registrar_solucion(uuid, uuid, text) to authenticated;
revoke all on function public.confirmar_cierre(uuid) from public, anon, authenticated;
grant execute on function public.confirmar_cierre(uuid) to authenticated;
revoke all on function public.entregar_relevo(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.entregar_relevo(uuid, uuid, text) to authenticated;
revoke all on function public.recibir_relevo(uuid) from public, anon, authenticated;
grant execute on function public.recibir_relevo(uuid) to authenticated;

commit;

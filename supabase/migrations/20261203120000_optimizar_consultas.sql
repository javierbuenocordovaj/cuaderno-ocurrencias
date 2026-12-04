-- Additive read-only RPCs. Apply before deploying the optimized history helper.
begin;

do $$
begin
  if current_setting('server_encoding') <> 'UTF8' then
    raise exception 'History search requires UTF8.';
  end if;
end;
$$;

-- Match the former NFD + U+0300..U+036F removal; lower uses database collation.
create function cuaderno_privado.normalizar_busqueda(p_texto text)
returns text language sql immutable strict security invoker set search_path = '' as $$
  select lower(regexp_replace(normalize(p_texto, NFD), U&'[\0300-\036F]', '', 'g'));
$$;

create function public.consultar_historial_pagina(
  p_filtros jsonb default '{}', p_busqueda text default '', p_pagina integer default 1)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  v_rol text := cuaderno_privado.rol_actual();
  v_busqueda text;
begin
  if v_rol is null then
    raise exception 'Reading not authorized.' using errcode = '42501';
  end if;
  if p_filtros is null or jsonb_typeof(p_filtros) <> 'object'
    or p_busqueda is null or char_length(p_busqueda) > 200
    or p_pagina is null or p_pagina < 1 or p_pagina > 1000000 then
    raise exception 'Invalid history query.' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(p_filtros) as f(clave)
    where f.clave not in ('desde','hasta','zona','operador','turno','categoria','tipo','estado','severidad','hora_desde','hora_hasta')) then
    raise exception 'Invalid history filters.' using errcode = '22023';
  end if;
  -- JavaScript length counts supplementary characters as two UTF-16 code units.
  if (select coalesce(sum(case when ascii(c.letra) > 65535 then 2 else 1 end), 0)
      from regexp_split_to_table(p_busqueda, '') as c(letra) where c.letra <> '') > 200 then
    raise exception 'History search exceeds 200 characters.' using errcode = '22023';
  end if;
  v_busqueda := cuaderno_privado.normalizar_busqueda(p_busqueda);

  -- Count, corrected page, rows and metadata all share this statement's snapshot.
  return (
    with filtrados as materialized (
      select r.id, r.fecha_creacion from public.reporte_registros r
      where cuaderno_privado.cumple_filtros(p_filtros,
        r.fecha_creacion,r.hora_lima,r.zona_id,r.creado_por,r.turno_id,r.categoria,r.tipo_id,r.estado,r.severidad)
        and (v_busqueda = '' or strpos(cuaderno_privado.normalizar_busqueda(
          r.ubicacion || E'\n' || r.descripcion), v_busqueda) > 0)
    ), conteo as (
      select count(*) as total from filtrados
    ), limites as (
      select total, least(p_pagina::bigint, greatest(1::bigint, (total + 19) / 20))::integer as pagina
      from conteo
    ), pagina_ids as (
      select r.id from filtrados r
      order by r.fecha_creacion desc, r.id desc
      limit 20 offset (select (l.pagina::bigint - 1) * 20 from limites l)
    ), pagina as (
      select r.* from public.reporte_registros r join pagina_ids p on p.id = r.id
    )
    select jsonb_build_object(
      'total', l.total, 'page', l.pagina, 'pageSize', 20,
      'records', coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object(
        'responsable_nombre', coalesce(nullif(pc.nombre_completo, ''), 'Responsable no disponible'),
        'finalizador_nombre', case when r.finalizado_por is null then null
          else coalesce(nullif(pf.nombre_completo, ''), 'Responsable no disponible') end)
        order by r.fecha_creacion desc, r.id desc)
        from pagina r left join public.perfiles pc on pc.id = r.creado_por
        left join public.perfiles pf on pf.id = r.finalizado_por), '[]'::jsonb),
      'catalogs', jsonb_build_object(
        'types', coalesce((select jsonb_agg(jsonb_build_object(
          'id', t.id, 'name', t.nombre, 'category', t.categoria) order by t.nombre, t.id)
          from public.tipos_ocurrencia t where t.categoria is not null), '[]'::jsonb),
        'operators', case when v_rol in ('tecnico','supervisor') then
          coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.nombre_completo)
            order by p.nombre_completo, p.id) from public.perfiles p where p.rol = 'operador'), '[]'::jsonb)
          else '[]'::jsonb end)
    ) from limites l
  );
end;
$$;

create function public.consultar_historial_detalle(p_registro uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if cuaderno_privado.rol_actual() is null then
    raise exception 'Reading not authorized.' using errcode = '42501';
  end if;
  if p_registro is null then
    raise exception 'Invalid record.' using errcode = '22023';
  end if;
  return (
    with registro as materialized (
      select r.* from public.reporte_registros r where r.id = p_registro
    )
    select jsonb_build_object(
      'record', (select to_jsonb(r) || jsonb_build_object(
        'responsable_nombre', coalesce(nullif(pc.nombre_completo, ''), 'Responsable no disponible'),
        'finalizador_nombre', case when r.finalizado_por is null then null
          else coalesce(nullif(pf.nombre_completo, ''), 'Responsable no disponible') end)
        from registro r left join public.perfiles pc on pc.id = r.creado_por
        left join public.perfiles pf on pf.id = r.finalizado_por),
      'events', coalesce((select jsonb_agg(to_jsonb(e) || jsonb_build_object(
        'responsable_nombre', coalesce(nullif(p.nombre_completo, ''), 'Responsable no disponible'))
        order by e.fecha_hora, e.evento, e.id)
        from public.cuaderno_eventos e left join public.perfiles p on p.id = e.operador_id
        where e.registro_id = p_registro and exists(select 1 from registro)), '[]'::jsonb)
    )
  );
end;
$$;

-- No SECURITY DEFINER, policy changes, data writes or new indexes.
revoke all on function cuaderno_privado.normalizar_busqueda(text) from public, anon, authenticated;
revoke all on function public.consultar_historial_pagina(jsonb,text,integer) from public, anon, authenticated;
revoke all on function public.consultar_historial_detalle(uuid) from public, anon, authenticated;
grant execute on function cuaderno_privado.normalizar_busqueda(text),
  public.consultar_historial_pagina(jsonb,text,integer), public.consultar_historial_detalle(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

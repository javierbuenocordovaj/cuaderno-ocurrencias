-- Manual checks only: NOT executed by the implementation agent.
-- Apply 20261203120000 first. Run blocks individually in a demo SQL Editor.
-- Replace placeholders with existing demo IDs. Do not create/modify data or users.

-- A. Owner inspection: both public RPCs must be invoker/stable; anon EXECUTE false.
select p.oid::regprocedure as funcion, p.prosecdef as security_definer, p.provolatile,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_puede_ejecutar,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_puede_ejecutar
from pg_proc p where p.oid in (
  'public.consultar_historial_pagina(jsonb,text,integer)'::regprocedure,
  'public.consultar_historial_detalle(uuid)'::regprocedure);

-- B. Repeat this transaction for an operator, technician and supervisor demo ID.
-- SET ROLE is essential: setting claims alone while remaining owner bypasses RLS.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'REEMPLAZAR_UUID_USUARIO', true);
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', 'REEMPLAZAR_UUID_USUARIO', 'role', 'authenticated')::text, true);
select auth.uid() as identidad, cuaderno_privado.rol_actual() as rol;

-- Exact authorized count, maximum 20 rows and initial page. No fixed demo totals.
with respuesta as (select public.consultar_historial_pagina('{}', '', 1) as datos)
select datos->>'total' as total, (select count(*) from public.reporte_registros) as total_visible,
  datos->>'page' as pagina, datos->>'pageSize' as tamano,
  jsonb_array_length(datos->'records') as filas,
  datos->'catalogs' as opciones_completas from respuesta;

-- Last-page correction, including zero results: page must be at least 1.
with respuesta as (select public.consultar_historial_pagina('{}', '', 1000000) as datos)
select datos->>'total' as total, datos->>'page' as pagina_corregida,
  greatest(1, ((datos->>'total')::bigint + 19) / 20) as ultima_pagina,
  jsonb_array_length(datos->'records') as filas from respuesta;

-- Exact descending IDs, including tie-breaker. Both arrays must be identical.
with respuesta as (select public.consultar_historial_pagina('{}', '', 1) as datos)
select (select jsonb_agg(item->>'id' order by posicion)
    from jsonb_array_elements(datos->'records') with ordinality as x(item,posicion)) as ids_rpc,
  (select jsonb_agg(id::text order by fecha_creacion desc,id desc) from (
    select id,fecha_creacion from public.reporte_registros
    order by fecha_creacion desc,id desc limit 20) base) as ids_esperados from respuesta;

-- Spanish composed/decomposed accents and literal wildcard characters.
select cuaderno_privado.normalizar_busqueda('ÁRBOL Ñandú 50%_A') = 'arbol nandu 50%_a' as acentos,
  cuaderno_privado.normalizar_busqueda(U&'A\0301RBOL') = 'arbol' as descompuesto;
select q.texto, r.datos->>'total' as total_rpc,
  (select count(*) from public.reporte_registros b where strpos(
    cuaderno_privado.normalizar_busqueda(b.ubicacion || E'\n' || b.descripcion),
    cuaderno_privado.normalizar_busqueda(q.texto)) > 0) as total_literal_esperado
from (values ('%'), ('_'), ('%_'), ('ÁGUA')) as q(texto)
cross join lateral (select public.consultar_historial_pagina('{}', q.texto, 1) as datos) r;

-- Combine actual filters; replace/extend the JSON with existing authorized IDs.
-- Compare total against the same predicates on reporte_registros under this role.
select public.consultar_historial_pagina(
  '{"categoria":"incidencia","estado":"pendiente"}', 'agua', 1);
select public.consultar_historial_pagina('{}', 'TERMINO_QUE_NO_EXISTA_EN_LA_DEMO_008111', 999);
-- If that term is absent: total 0, page 1, records [], complete catalogs.
rollback;

-- C. Detail: replace with a visible ID, then inspect event order and states.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'REEMPLAZAR_UUID_USUARIO', true);
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', 'REEMPLAZAR_UUID_USUARIO', 'role', 'authenticated')::text, true);
select public.consultar_historial_detalle('REEMPLAZAR_UUID_REGISTRO_VISIBLE'::uuid);
select id,evento,fecha_hora,estado_historico,estado_actual,descripcion
from public.cuaderno_eventos where registro_id = 'REEMPLAZAR_UUID_REGISTRO_VISIBLE'::uuid
order by fecha_hora,evento,id;
-- Confirm this UUID is absent first; expected record null and events [].
select public.consultar_historial_detalle('00000000-0000-0000-0000-000000000000');
-- As operator, use an existing record/zone known from a global reader, outside scope.
-- Expected: same null/[] detail; page has total 0, no unauthorized records.
select public.consultar_historial_detalle('REEMPLAZAR_UUID_REGISTRO_AJENO'::uuid);
select public.consultar_historial_pagina(
  jsonb_build_object('zona','REEMPLAZAR_UUID_ZONA_AJENA'), '', 1);
rollback;

-- D. Error cases: run each in its own fresh block with the claims from B.
-- SELECT public.consultar_historial_pagina('{}', repeat('a',201),1); -- 22023
-- SELECT public.consultar_historial_pagina('{}', repeat('😀',101),1); -- 22023 (UTF-16)
-- SELECT public.consultar_historial_pagina('{}', '',0); -- 22023
-- With an existing inactive demo profile: both RPCs must reject with 42501.
-- With role anon: EXECUTE must be denied. Do not disable RLS or edit profiles.
-- API checks: unauthorized zone / missing or hidden ID => 403; invalid input => 400.

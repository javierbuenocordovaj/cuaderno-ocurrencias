-- SOLO LECTURA. Revisar destino en Dashboard y copia de seguridad antes de actuar.
-- No consulta contraseñas ni tokens. Ejecutar contra el modelo inicial.
select current_database(), current_user, current_setting('server_version');
select estado,count(*) from public.ocurrencias group by estado order by estado;
select o.id as registro_id,o.tipo_id,t.nombre as tipo_anterior,o.estado,
  o.fecha_solucion,
  (select count(*) from public.anotaciones n where n.ocurrencia_id=o.id
    and n.estado_resultante='solucionada_por_confirmar' and n.fecha_hora=o.fecha_solucion) as soluciones_coincidentes
from public.ocurrencias o join public.tipos_ocurrencia t on t.id=o.tipo_id order by o.fecha_creacion,o.id;
-- Revisar el contenido de cada registro en un entorno autorizado, no copiar datos reales al código.
-- El plan conversion_0032 necesita tipo nuevo y severidad explícita para CADA ID anterior.
select a.id as asignacion_a,b.id as asignacion_b,a.zona_id,a.operador_id
from public.asignaciones_turno a join public.asignaciones_turno b on a.id<b.id
  and (a.zona_id=b.zona_id or a.operador_id=b.operador_id)
  and a.inicio<b.fin and b.inicio<a.fin;
select id,nombre,hora_inicio,hora_fin from public.turnos order by hora_inicio;
select tablename,policyname,qual from pg_policies where schemaname='public' order by tablename,policyname;

-- Solo lectura. Ejecutar completo como postgres, inmediatamente después de la carga.
-- Los resultados esperados corresponden al lote inicial, antes de usar la aplicación.
-- Tarea 008.4: escenario Centro 7, Norte 0 y Sur 20; no reinicia ni modifica datos.
begin transaction read only;
set local time zone 'America/Lima';

-- 384 = 192 actividades + 192 incidencias; 357 finalizadas y 27 pendientes.
select count(*) as total,
  count(*) filter(where categoria='actividad') as actividades,
  count(*) filter(where categoria='incidencia') as incidencias,
  count(*) filter(where estado='finalizada') as finalizadas,
  count(*) filter(where estado='pendiente') as pendientes,
  round(100.0*count(*) filter(where estado='finalizada')/nullif(count(*),0),2) as porcentaje_finalizadas,
  count(*)=384 and count(*) filter(where categoria='actividad')=192
    and count(*) filter(where categoria='incidencia')=192
    and count(*) filter(where estado='finalizada')=357
    and count(*) filter(where estado='pendiente')=27 as escenario_inicial_correcto
from public.ocurrencias;

-- LEFT JOIN mantiene visible Zona Norte incluso con cero pendientes.
with esperado(zona,pendientes) as (values ('Zona Centro',7),('Zona Norte',0),('Zona Sur',20))
select e.zona,e.pendientes as pendientes_esperados,count(o.id) as pendientes_actuales,
  z.id is not null and count(o.id)=e.pendientes as correcto
from esperado e left join public.zonas z on z.nombre=e.zona
left join public.ocurrencias o on o.zona_id=z.id and o.estado='pendiente'
group by e.zona,e.pendientes,z.id order by e.zona;

-- Doce meses completos anteriores al mes de ejecución (Lima).
select to_char(date_trunc('month',fecha_creacion at time zone 'America/Lima'),'YYYY-MM') as mes,
  count(*) as total, count(*) filter(where categoria='actividad') as actividades,
  count(*) filter(where categoria='incidencia') as incidencias,
  count(*) filter(where estado='pendiente') as pendientes,
  count(*) filter(where estado='finalizada') as finalizadas
from public.ocurrencias group by 1 order by 1;

select z.nombre as zona,o.categoria,coalesce(o.severidad,'No aplica') as severidad,
  count(*) as total,count(*) filter(where o.estado='pendiente') as pendientes
from public.ocurrencias o join public.zonas z on z.id=o.zona_id
group by z.nombre,o.categoria,o.severidad order by z.nombre,o.categoria,o.severidad;

-- Solo incidencias: 96 bajas, 67 medias y 29 altas.
select severidad,count(*) as total,
  round(100.0*count(*)/nullif(sum(count(*)) over(),0),2) as porcentaje
from public.ocurrencias where categoria='incidencia' group by severidad order by severidad;

select p.nombre_completo as operador,t.nombre as turno,o.categoria,count(*) as total
from public.ocurrencias o join public.perfiles p on p.id=o.creado_por
join public.asignaciones_turno a on a.id=o.asignacion_id join public.turnos t on t.id=a.turno_id
group by p.nombre_completo,t.nombre,o.categoria order by p.nombre_completo,t.nombre,o.categoria;

-- Separar los casos complejos evita confundir sus 1–3 días con los rangos normales.
select o.categoria,t.nombre as tipo,
  case when o.fecha_finalizacion-o.fecha_creacion>=interval '24 hours'
    then 'Complejo (1–3 días)' else 'Atención ordinaria' end as atencion,
  count(*) as finalizadas,
  round((extract(epoch from avg(o.fecha_finalizacion-o.fecha_creacion))/3600)::numeric,2) as horas_promedio,
  min(o.fecha_finalizacion-o.fecha_creacion) as minimo,
  max(o.fecha_finalizacion-o.fecha_creacion) as maximo
from public.ocurrencias o join public.tipos_ocurrencia t on t.id=o.tipo_id
where o.estado='finalizada' group by o.categoria,t.nombre,atencion order by o.categoria,t.nombre,atencion;

select count(*) as casos_con_continuidad_entre_turnos from public.ocurrencias o
where exists(select 1 from public.anotaciones n where n.ocurrencia_id=o.id and n.sesion_id<>o.sesion_id);

-- Programación vigente AHORA: una asignación por operador, incluso antes de las 06:00.
-- Deben aparecer las dos cuentas, con una asignación correcta y sin sesión iniciada.
with esperado(codigo,zona) as (values ('OP-DEMO-001','Zona Centro'),('OP-DEMO-002','Zona Norte'))
select e.codigo,e.zona as zona_esperada,count(a.id) as asignaciones_vigentes,
  count(s.id) as sesiones_actuales_iniciadas,
  count(a.id)=1 and count(s.id)=0
    and bool_and(coalesce(z.nombre=e.zona,false)) as listo_para_demostracion
from esperado e left join public.perfiles p
  on p.codigo_trabajador=e.codigo and p.activo and p.rol='operador'
left join public.asignaciones_turno a on a.operador_id=p.id
  and a.inicio<=current_timestamp and a.fin>current_timestamp
left join public.zonas z on z.id=a.zona_id
left join public.sesiones_turno s on s.asignacion_id=a.id
group by e.codigo,e.zona order by e.codigo;

select p.codigo_trabajador,p.nombre_completo,z.nombre as zona,t.nombre as turno,
  a.inicio at time zone 'America/Lima' as inicio_lima,
  a.fin at time zone 'America/Lima' as fin_lima,
  not exists(select 1 from public.sesiones_turno s where s.asignacion_id=a.id) as sin_sesion_iniciada
from public.asignaciones_turno a join public.perfiles p on p.id=a.operador_id
join public.zonas z on z.id=a.zona_id join public.turnos t on t.id=a.turno_id
where a.inicio<=current_timestamp and a.fin>current_timestamp order by p.codigo_trabajador;

-- Noche anterior y los catorce días completos de demostración: 86 filas al cargar.
select p.codigo_trabajador,z.nombre as zona,t.nombre as turno,
  a.inicio at time zone 'America/Lima' as inicio_lima,a.fin at time zone 'America/Lima' as fin_lima
from public.asignaciones_turno a join public.perfiles p on p.id=a.operador_id
join public.zonas z on z.id=a.zona_id join public.turnos t on t.id=a.turno_id
where a.inicio>=((current_date-1)+time '22:00') at time zone 'America/Lima'
  and a.inicio<((current_date+14)+time '06:00') at time zone 'America/Lima'
order by p.codigo_trabajador,a.inicio;

-- Cuentas y catálogos visibles, sin consultar ni mostrar credenciales.
select p.codigo_trabajador,p.nombre_completo,p.rol,p.activo,u.id is not null as cuenta_auth_presente
from public.perfiles p left join auth.users u on u.id=p.id order by p.codigo_trabajador;
select (select count(*) from auth.users) as cuentas_auth,
  (select count(*) from public.perfiles) as perfiles,
  (select count(*) from public.zonas) as zonas,
  (select count(*) from public.reservorios) as reservorios,
  (select count(*) from public.turnos) as turnos,
  (select count(*) from public.tipos_ocurrencia) as tipos;

-- Todos los contadores de problemas deben dar CERO tras la carga.
select 'Asignaciones superpuestas por operador o zona' as comprobacion,count(*) as problemas
from public.asignaciones_turno a join public.asignaciones_turno b on a.id<b.id
  and (a.operador_id=b.operador_id or a.zona_id=b.zona_id) and a.inicio<b.fin and b.inicio<a.fin
union all
select 'Sesiones incoherentes',count(*) from public.sesiones_turno s
left join public.asignaciones_turno a on a.id=s.asignacion_id
where a.id is null or s.operador_id<>a.operador_id or s.zona_id<>a.zona_id
  or s.ingreso<a.inicio or s.salida is null or s.salida>a.fin or s.salida<=s.ingreso
  or s.cierre_administrativo is not null
union all
select 'Ocurrencias sin correspondencia de autor, sesión, tipo o zona',count(*) from public.ocurrencias o
left join public.sesiones_turno s on s.id=o.sesion_id
left join public.asignaciones_turno a on a.id=o.asignacion_id
left join public.tipos_ocurrencia t on t.id=o.tipo_id
left join public.reservorios r on r.id=o.reservorio_id and r.zona_id=o.zona_id
where s.id is null or a.id is null or t.id is null or t.categoria<>o.categoria
  or (o.reservorio_id is not null and r.id is null)
  or o.creado_por<>s.operador_id or o.asignacion_id<>s.asignacion_id or o.zona_id<>s.zona_id
  or o.fecha_creacion<s.ingreso or o.fecha_creacion>s.salida or o.fecha_creacion>=a.fin
union all
select 'Anotaciones sin coherencia temporal o autoría',count(*) from public.anotaciones n
left join public.ocurrencias o on o.id=n.ocurrencia_id
left join public.sesiones_turno s on s.id=n.sesion_id
left join public.asignaciones_turno a on a.id=n.asignacion_id
where o.id is null or s.id is null or a.id is null or n.usuario_id<>s.operador_id
  or n.asignacion_id<>s.asignacion_id or n.zona_id<>s.zona_id or n.zona_id<>o.zona_id
  or n.fecha_hora<s.ingreso or n.fecha_hora>s.salida or n.fecha_hora>=a.fin
  or n.fecha_hora<o.fecha_creacion or n.fecha_hora>o.fecha_finalizacion
  or (n.evento='seguimiento' and n.estado_resultante<>'pendiente')
  or (n.evento='finalizacion' and (n.estado_resultante<>'finalizada' or o.estado<>'finalizada'
    or n.usuario_id is distinct from o.finalizado_por or n.fecha_hora is distinct from o.fecha_finalizacion))
union all
select 'Estados o anotaciones de finalización inconsistentes',count(*) from public.ocurrencias o
where (select count(*) from public.anotaciones n where n.ocurrencia_id=o.id and n.evento='finalizacion')
    <>case when o.estado='finalizada' then 1 else 0 end
  or not exists(select 1 from public.anotaciones n where n.ocurrencia_id=o.id and n.evento='seguimiento')
  or (o.estado='finalizada' and (o.fecha_finalizacion<o.fecha_creacion
    or o.fecha_solucion is distinct from o.fecha_finalizacion or o.fecha_cierre is distinct from o.fecha_finalizacion))
  or (o.estado='pendiente' and (o.finalizado_por is not null or o.fecha_finalizacion is not null
    or o.fecha_solucion is not null or o.fecha_cierre is not null))
union all
select 'Fechas fuera de los doce meses completos',count(*) from public.ocurrencias
where fecha_creacion<(date_trunc('month',current_date)-interval '12 months')
  or fecha_creacion>=date_trunc('month',current_date) or fecha_finalizacion>=date_trunc('month',current_date)
union all
select 'Sesiones de demostración iniciadas',count(*) from public.sesiones_turno s
join public.asignaciones_turno a on a.id=s.asignacion_id
where a.inicio>=((current_date-1)+time '22:00') at time zone 'America/Lima'
union all
select 'Confirmaciones y relevos del modelo anterior',
  (select count(*) from public.confirmaciones_cierre)+(select count(*) from public.relevos_turno);

commit;

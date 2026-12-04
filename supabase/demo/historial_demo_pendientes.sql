-- Tarea 008.4. Escenarios de demostración: Centro 7, Norte 0, Sur 20. Ejecutar COMPLETO como postgres solo en el proyecto académico.
-- DESTRUCTIVO: reemplaza todos los datos operativos, incluidas pruebas manuales.
-- No ejecutado por el agente. Sin respaldos, cambios de estructura ni excepciones RLS.
begin;
set local time zone 'America/Lima';

do $$
declare
  v_hoy date := current_date;
  v_hasta date := date_trunc('month', current_date)::date;
  v_desde date := (date_trunc('month', current_date) - interval '12 months')::date;
  v_cantidades int[] := array[28,34,30,36,29,33,31,35,27,32,38,31];
  v_codigos text[] := array['OP-DEMO-001','OP-DEMO-002','TEC-DEMO-001','SUP-DEMO-001'];
  v_roles text[] := array['operador','operador','tecnico','supervisor'];
  v_nombres text[] := array['Carlos Mendoza','Miguel Torres','Luis Herrera','Roberto Salazar'];
  v_usuarios uuid[] := array[]::uuid[];
  v_zonas uuid[];
  v_turnos uuid[];
  v_horas time[];
  v_catalogos bigint[];
  v_actuales bigint[];
  v_id uuid; v_asignacion uuid; v_sesion uuid; v_ocurrencia uuid; v_tipo uuid; v_reservorio uuid;
  v_zona uuid; v_operador uuid;
  v_m int; v_b int; v_h int; v_j int; v_i int; v_d int; v_turno int; v_clase int;
  v_total int := 0; v_incidencias int := 0; v_actividades int := 0; v_severidad_num int;
  v_mes date; v_dia date; v_inicio timestamptz; v_fecha timestamptz; v_fin timestamptz;
  v_categoria text; v_tipo_nombre text; v_severidad text; v_ubicacion text;
  v_descripcion text; v_motivo text; v_seguimiento text; v_finalizacion text;
  v_pendiente boolean;
  v_candidatos_sur int := 0;
  v_pendientes_centro int := 0;
  v_origen record; v_destino record; v_relevo record;
begin
  -- Estas comprobaciones ocurren ANTES de borrar. No crean cuentas ni catálogos.
  if current_user <> 'postgres' then
    raise exception 'Ejecutar como postgres, únicamente en el proyecto académico autorizado';
  end if;
  if (select count(*) from auth.users) <> 4 or (select count(*) from public.perfiles) <> 4 then
    raise exception 'Se esperan exactamente las cuatro cuentas y perfiles de demostración';
  end if;
  for v_i in 1..4 loop
    select p.id into strict v_id from public.perfiles p join auth.users u on u.id=p.id
      where p.codigo_trabajador=v_codigos[v_i] and p.rol=v_roles[v_i] and p.activo;
    v_usuarios := array_append(v_usuarios,v_id);
  end loop;
  select array_agg(id order by nombre) into v_zonas from public.zonas
    where activo and nombre in ('Zona Norte','Zona Centro','Zona Sur');
  if coalesce(cardinality(v_zonas),0) <> 3 or exists (
    select 1 from public.zonas z where z.id=any(v_zonas)
      and not exists(select 1 from public.reservorios r where r.zona_id=z.id and r.activo)
  ) then
    raise exception 'Se requieren las tres zonas ficticias y reservorios activos en cada una';
  end if;
  select array_agg(id order by hora_inicio), array_agg(hora_inicio order by hora_inicio)
    into v_turnos,v_horas from public.turnos where vigente;
  if coalesce(cardinality(v_turnos),0) <> 3
    or v_horas <> array[time '06:00',time '14:00',time '22:00']
    or exists(select 1 from public.turnos where vigente
      and hora_fin <> (hora_inicio+interval '8 hours')::time) then
    raise exception 'Se requieren los tres turnos vigentes de ocho horas del modelo funcional';
  end if;
  if (select count(*) from public.tipos_ocurrencia where activo and
      ((categoria='actividad' and nombre in ('Apertura de válvula','Cierre de válvula',
        'Operación de reservorio','Verificación rutinaria','Otros'))
      or (categoria='incidencia' and nombre in ('Fuga de agua','Falta de agua',
        'Problemas de presión','Incidencia en reservorio','Otros')))) <> 10 then
    raise exception 'Faltan los diez tipos activos del modelo funcional';
  end if;
  v_catalogos := array[(select count(*) from auth.users),(select count(*) from public.perfiles),
    (select count(*) from public.zonas),(select count(*) from public.reservorios),
    (select count(*) from public.turnos),(select count(*) from public.tipos_ocurrencia)];

  -- Todas las dependencias operativas explícitas, en una sola orden RESTRICT.
  truncate table public.anotaciones, public.confirmaciones_cierre, public.relevos_turno,
    public.ocurrencias, public.sesiones_turno, public.asignaciones_turno restrict;
  for v_i in 1..4 loop
    update public.perfiles set nombre_completo=v_nombres[v_i] where id=v_usuarios[v_i];
  end loop;

  for v_m in 0..11 loop
    v_mes := (v_desde+make_interval(months=>v_m))::date;
    -- Cuatro bloques separados: días 2, 8, 14 y 20; cuatro días por bloque.
    -- Una zona por bloque y operadores alternos: continuidad sin solapamientos.
    for v_b in 1..4 loop
      v_zona := v_zonas[1+mod(v_m+v_b-1,3)];
      for v_h in 0..11 loop
        v_turno := 1+mod(v_h,3);
        v_dia := v_mes+1+6*(v_b-1)+v_h/3;
        v_inicio := (v_dia+v_horas[v_turno]) at time zone 'America/Lima';
        v_operador := v_usuarios[1+mod(v_m+v_b+v_h,2)];
        insert into public.asignaciones_turno(operador_id,zona_id,turno_id,inicio,fin)
          values(v_operador,v_zona,v_turnos[v_turno],v_inicio,v_inicio+interval '8 hours')
          returning id into v_asignacion;
        insert into public.sesiones_turno(asignacion_id,zona_id,operador_id,ingreso,salida)
          values(v_asignacion,v_zona,v_operador,v_inicio,v_inicio+interval '8 hours');
      end loop;
    end loop;

    for v_j in 1..v_cantidades[v_m+1] loop
      v_total := v_total+1;
      v_b := 1+mod(v_j-1,4);
      v_zona := v_zonas[1+mod(v_m+v_b-1,3)];
      v_turno := 1+mod(v_j+v_j/4+v_m,3);
      v_dia := v_mes+1+6*(v_b-1);
      v_fecha := ((v_dia+v_horas[v_turno]) at time zone 'America/Lima')
        + make_interval(mins=>30+mod(v_j*17,240));
      select a.id as asignacion_id,s.id as sesion_id,a.operador_id into strict v_origen
        from public.asignaciones_turno a join public.sesiones_turno s on s.asignacion_id=a.id
        where a.zona_id=v_zona and v_fecha>=a.inicio and v_fecha<a.fin;
      v_categoria := case when mod(v_total,2)=1 then 'actividad' else 'incidencia' end;
      if v_categoria='actividad' then
        v_actividades := v_actividades+1;
        v_clase := 1+mod(v_actividades*3+v_m,5);
        v_tipo_nombre := (array['Apertura de válvula','Cierre de válvula','Operación de reservorio',
          'Verificación rutinaria','Otros'])[v_clase];
        v_severidad := null;
        v_pendiente := false;
        v_fin := v_fecha+make_interval(mins=>20+mod(v_actividades*19,101));
      else
        v_incidencias := v_incidencias+1;
        v_clase := 1+mod(v_incidencias*3+v_m,5);
        v_tipo_nombre := (array['Fuga de agua','Falta de agua','Problemas de presión',
          'Incidencia en reservorio','Otros'])[v_clase];
        -- Permutación de 0..191: 96 bajas, 67 medias y 29 altas, intercaladas.
        v_severidad_num := mod((v_incidencias-1)*73,192);
        v_severidad := case when v_severidad_num<96 then 'baja'
          when v_severidad_num<163 then 'media' else 'alta' end;
        -- Escenarios de demostración: Centro 7, Norte 0, Sur 20.
        -- El orden de zonas es Centro, Norte, Sur (por nombre).
        v_pendiente := false;
        if v_zona=v_zonas[1] and v_m=10 and v_pendientes_centro<7 then
          v_pendiente := true;
          v_pendientes_centro := v_pendientes_centro+1;
        elsif v_zona=v_zonas[3] and v_m>=8 then
          v_candidatos_sur := v_candidatos_sur+1;
          v_pendiente := v_candidatos_sur>2;
        end if;
        v_fin := v_fecha+case v_clase
          when 1 then make_interval(mins=>120+mod(v_incidencias*37,601))
          when 2 then make_interval(mins=>30+mod(v_incidencias*29,451))
          when 3 then make_interval(mins=>60+mod(v_incidencias*31,301))
          when 4 then make_interval(mins=>60+mod(v_incidencias*43,661))
          else make_interval(mins=>60+mod(v_incidencias*23,301)) end;
        if mod(v_incidencias,13)=0 then
          v_fin := v_fecha+make_interval(hours=>24+mod(v_incidencias*11,49));
        end if;
        -- En pendientes, v_fin solo limita los seguimientos; NO es una resolución.
        if v_pendiente then v_fin := v_fecha+interval '30 hours'; end if;
      end if;
      select id into strict v_tipo from public.tipos_ocurrencia
        where activo and categoria=v_categoria and nombre=v_tipo_nombre;
      select id into v_reservorio from public.reservorios where activo and zona_id=v_zona
        order by id offset mod(v_j,2) limit 1;
      if v_reservorio is null then
        select id into strict v_reservorio from public.reservorios
          where activo and zona_id=v_zona order by id limit 1;
      end if;
      -- Topónimos deliberadamente ficticios; sector estable por zona, tramo variable.
      v_ubicacion := (array['Sector Brisa de Papel','Sector Loma de Cristal',
        'Sector Valle de Nubes'])[array_position(v_zonas,v_zona)]
        ||format(', pasaje %s, tramo %s',1+mod(v_j+v_m,7),1+mod(v_j*3,9));

      if v_categoria='actividad' then
        v_motivo := (array['Restituir el reparto según la programación de distribución.',
          'Regular el caudal antes de una intervención coordinada.',
          'Mantener el volumen operativo del reservorio.',
          'Comprobar las condiciones operativas de la red.',
          'Coordinar el reparto entre sectores y comunicar las maniobras.'])[v_clase];
        v_descripcion := case v_clase
          when 1 then (array['Apertura gradual de la válvula de ingreso; se vigila la respuesta de la red.',
            'Habilitación del ramal de distribución tras la coordinación del reparto.',
            'Apertura controlada de la válvula de sector para recuperar el abastecimiento.'])[1+mod(v_j+v_m,3)]
          when 2 then (array['Cierre progresivo de válvula para aislar el tramo comunicado a mantenimiento.',
            'Reducción y cierre del paso al concluir la franja de reparto del sector.',
            'Aislamiento temporal del ramal; distribución informa a monitoreo el cambio de maniobra.'])[1+mod(v_j+v_m,3)]
          when 3 then (array['Regulación de ingreso al reservorio y comprobación del nivel antes del reparto.',
            'Maniobra de salida del reservorio para equilibrar la distribución entre sectores.',
            'Ajuste gradual de válvulas del reservorio con seguimiento del nivel por monitoreo.'])[1+mod(v_j+v_m,3)]
          when 4 then case when v_turno=3
            then format('Verificación nocturna de nivel y presión: lectura de %s m.c.a.; sin medición de cloro.',18+mod(v_j,13))
            else format('Verificación diurna de nivel, presión y cloro residual: lectura de 0.%s mg/L.',3+mod(v_j,5)) end
          else (array['Coordinación con monitoreo para alternar el reparto sin cambios bruscos de presión.',
            'Comunicación al técnico de las lecturas del sector y revisión de la secuencia de maniobras.',
            'Coordinación de distribución con mantenimiento para habilitar acceso al tramo aislado.'])[1+mod(v_j+v_m,3)] end;
        v_seguimiento := 'Distribución comprueba la respuesta de la red y comunica las lecturas a monitoreo.';
        v_finalizacion := (array['Apertura completada; distribución verifica abastecimiento estable en los puntos de control.',
          'Cierre completado; se verifica el aislamiento y se comunica la condición operativa.',
          'Maniobra terminada; monitoreo confirma nivel estable y distribución verifica el reparto.',
          'Verificación concluida; se comunican las lecturas al técnico, sin desviaciones operativas.',
          'Coordinación completada; se confirma la secuencia de maniobras con las áreas participantes.'])[v_clase];
      else
        v_motivo := (array['Pérdida de agua que requiere localización y reparación por las áreas responsables.',
          'Interrupción del abastecimiento que requiere comprobar la ruta de distribución.',
          'Desviación de presión que requiere contrastar lecturas y regular el reparto.',
          'Condición anómala del reservorio que requiere evaluación técnica.',
          'Condición operativa no habitual que requiere coordinación entre áreas.'])[v_clase];
        v_descripcion := case v_clase
          when 1 then (array['Afloramiento junto a la línea de distribución; se solicita evaluación de mantenimiento.',
            'Caída de caudal sin fuga visible; se solicita a control de pérdidas puntualizar el tramo.',
            'Humedad persistente en la berma; distribución verifica el sector y coordina la atención.'])[1+mod(v_j+v_m,3)]
          when 2 then (array['Ausencia de agua en el punto de control al iniciar el reparto del sector.',
            'El ramal no recupera abastecimiento tras la apertura; se contrasta el caudal con monitoreo.',
            'Interrupción del suministro en la parte alta; distribución revisa niveles y posición de válvulas.'])[1+mod(v_j+v_m,3)]
          when 3 then (array['Presión insuficiente en el extremo del ramal durante la franja de reparto.',
            'Oscilaciones de presión al cambiar el reparto; se solicita contraste de lecturas a monitoreo.',
            'Presión elevada en el punto bajo; distribución evalúa la regulación con el técnico.'])[1+mod(v_j+v_m,3)]
          when 4 then (array['Descenso de nivel fuera de lo previsto; monitoreo comunica la condición del reservorio.',
            'Respuesta irregular de la válvula de salida del reservorio; se coordina revisión de mantenimiento.',
            'Diferencia entre lectura local y reporte de nivel; se solicita evaluación al técnico.'])[1+mod(v_j+v_m,3)]
          else (array['Indicador local de caudal sin lectura; se mantiene comprobación manual coordinada con monitoreo.',
            'Acceso a cámara de válvulas obstruido; distribución coordina su habilitación con mantenimiento.',
            'Comunicación intermitente de lecturas; monitoreo solicita verificaciones locales al equipo de distribución.'])[1+mod(v_j+v_m,3)] end;
        v_seguimiento := (array['Distribución delimita el sector; control de pérdidas puntualiza si no hay fuga visible y mantenimiento programa la reparación.',
          'Distribución contrasta niveles con monitoreo, verifica válvulas y coordina la recuperación del reparto.',
          'Monitoreo contrasta lecturas; el técnico indica la regulación y distribución realiza las maniobras.',
          'Monitoreo comprueba el nivel; el técnico evalúa la condición y mantenimiento atiende los componentes que requieren reparación.',
          'Distribución mantiene verificación local y coordina con monitoreo y mantenimiento la atención del impedimento.'])[v_clase];
        v_finalizacion := (array['Mantenimiento comunica la reparación de la fuga. Distribución realiza la apertura gradual y comprueba presión y restablecimiento del servicio.',
          'Distribución completa las maniobras coordinadas; monitoreo confirma recuperación del caudal y se comprueba el abastecimiento del sector.',
          'Tras la indicación del técnico, distribución regula las válvulas; monitoreo confirma presión estable y se verifica el servicio.',
          'El técnico confirma la condición operativa y mantenimiento concluye la intervención requerida; distribución verifica nivel y reparto restablecidos.',
          'El área responsable comunica la atención; distribución verifica la operación local y monitoreo confirma lecturas estables.'])[v_clase];
        if mod(v_incidencias,13)=0 then
          v_descripcion := v_descripcion||' Caso complejo: requiere localización y evaluación técnica en varios turnos.';
          v_seguimiento := v_seguimiento||' La evaluación continúa entre turnos antes de autorizar el restablecimiento.';
        end if;
      end if;
      insert into public.ocurrencias(zona_id,reservorio_id,tipo_id,categoria,asignacion_id,sesion_id,
        creado_por,ubicacion,descripcion,motivo,severidad,fecha_creacion)
        values(v_zona,case when v_clase=3 and v_categoria='actividad'
            or v_clase=4 and v_categoria='incidencia' then v_reservorio end,
          v_tipo,v_categoria,v_origen.asignacion_id,v_origen.sesion_id,v_origen.operador_id,
          v_ubicacion,v_descripcion,v_motivo,v_severidad,v_fecha)
        returning id into v_ocurrencia;
      insert into public.anotaciones(ocurrencia_id,zona_id,usuario_id,asignacion_id,sesion_id,
        descripcion,estado_resultante,evento,fecha_hora)
        values(v_ocurrencia,v_zona,v_origen.operador_id,v_origen.asignacion_id,v_origen.sesion_id,
          v_seguimiento,'pendiente','seguimiento',v_fecha+interval '10 minutes');
      -- El operador entrante recibe el caso en SU sesión, sin atribuirle el registro original.
      for v_relevo in
        select a.id as asignacion_id,s.id as sesion_id,a.operador_id,a.inicio
          from public.asignaciones_turno a join public.sesiones_turno s on s.asignacion_id=a.id
          where a.zona_id=v_zona and a.inicio>v_fecha and a.inicio+interval '15 minutes'<v_fin
          order by a.inicio
      loop
        insert into public.anotaciones(ocurrencia_id,zona_id,usuario_id,asignacion_id,sesion_id,
          descripcion,estado_resultante,evento,fecha_hora)
          values(v_ocurrencia,v_zona,v_relevo.operador_id,v_relevo.asignacion_id,v_relevo.sesion_id,
            'Se recibe el pendiente del turno anterior. '||v_seguimiento,
            'pendiente','seguimiento',v_relevo.inicio+interval '15 minutes');
      end loop;
      if not v_pendiente then
        select a.id as asignacion_id,s.id as sesion_id,a.operador_id into strict v_destino
          from public.asignaciones_turno a join public.sesiones_turno s on s.asignacion_id=a.id
          where a.zona_id=v_zona and v_fin>=a.inicio and v_fin<a.fin;
        insert into public.anotaciones(ocurrencia_id,zona_id,usuario_id,asignacion_id,sesion_id,
          descripcion,estado_resultante,evento,fecha_hora)
          values(v_ocurrencia,v_zona,v_destino.operador_id,v_destino.asignacion_id,v_destino.sesion_id,
            v_finalizacion,'finalizada','finalizacion',v_fin);
        update public.ocurrencias set estado='finalizada',finalizado_por=v_destino.operador_id,
          fecha_finalizacion=v_fin,fecha_solucion=v_fin,fecha_cierre=v_fin where id=v_ocurrencia;
      end if;
    end loop;
  end loop;

  -- 43 asignaciones por operador: noche anterior y hoy..hoy+13 en los tres turnos.
  -- Zonas distintas y fijas: ambas cuentas pueden iniciar en cualquier franja.
  -- Es una facilidad académica, NO una planificación laboral real.
  for v_i in 1..2 loop
    for v_d in -1..13 loop
      for v_turno in 1..3 loop
        if v_d=-1 and v_turno<>3 then continue; end if;
        v_inicio := ((v_hoy+v_d)+v_horas[v_turno]) at time zone 'America/Lima';
        insert into public.asignaciones_turno(operador_id,zona_id,turno_id,inicio,fin)
          values(v_usuarios[v_i],v_zonas[v_i],v_turnos[v_turno],v_inicio,v_inicio+interval '8 hours');
      end loop;
    end loop;
  end loop;

  -- Validaciones obligatorias: cualquier excepción revierte también el TRUNCATE.
  if (select count(*) from public.ocurrencias)<>384
    or (select count(*) from public.ocurrencias where categoria='actividad')<>192
    or (select count(*) from public.ocurrencias where categoria='incidencia')<>192
    or (select count(*) from public.ocurrencias where estado='finalizada')<>357
    or (select count(*) from public.ocurrencias where estado='pendiente')<>27
    or (select count(*) from public.ocurrencias where severidad='baja')<>96
    or (select count(*) from public.ocurrencias where severidad='media')<>67
    or (select count(*) from public.ocurrencias where severidad='alta')<>29 then
    raise exception 'Totales, estados o severidades distintos de la distribución prevista';
  end if;
  if (select count(*) from public.ocurrencias where zona_id=v_zonas[1] and estado='pendiente')<>7
    or (select count(*) from public.ocurrencias where zona_id=v_zonas[2] and estado='pendiente')<>0
    or (select count(*) from public.ocurrencias where zona_id=v_zonas[3] and estado='pendiente')<>20 then
    raise exception 'Distribución de pendientes por zona incorrecta';
  end if;
  for v_m in 0..11 loop
    if (select count(*) from public.ocurrencias where
      date_trunc('month',fecha_creacion at time zone 'America/Lima')::date=
        (v_desde+make_interval(months=>v_m))::date)<>v_cantidades[v_m+1] then
      raise exception 'Distribución mensual incorrecta en el mes %',v_m+1;
    end if;
  end loop;
  if exists(select 1 from public.ocurrencias where fecha_creacion<v_desde::timestamptz
      or fecha_creacion>=v_hasta::timestamptz or fecha_finalizacion>=v_hasta::timestamptz
      or (estado='pendiente' and (categoria<>'incidencia'
        or fecha_creacion<(v_hasta-interval '4 months')))
      or (estado='finalizada' and (fecha_solucion is distinct from fecha_finalizacion
        or fecha_cierre is distinct from fecha_finalizacion or fecha_finalizacion<fecha_creacion))
      or (estado='pendiente' and (fecha_solucion is not null or fecha_cierre is not null))) then
    raise exception 'Fechas, resolución o concentración de pendientes incoherentes';
  end if;
  if exists(select 1 from public.sesiones_turno s left join public.asignaciones_turno a on a.id=s.asignacion_id
    where a.id is null or s.operador_id<>a.operador_id or s.zona_id<>a.zona_id
      or s.ingreso<a.inicio or s.salida is null or s.salida>a.fin or s.salida<=s.ingreso
      or s.cierre_administrativo is not null or s.salida>=v_hasta::timestamptz) then
    raise exception 'Sesiones históricas incoherentes o sesiones actuales iniciadas';
  end if;
  if exists(select 1 from public.ocurrencias o
    left join public.sesiones_turno s on s.id=o.sesion_id
    left join public.asignaciones_turno a on a.id=o.asignacion_id
    left join public.tipos_ocurrencia t on t.id=o.tipo_id
    where s.id is null or a.id is null or t.id is null or t.categoria<>o.categoria
      or o.creado_por<>s.operador_id or o.asignacion_id<>s.asignacion_id
      or o.zona_id<>s.zona_id or o.fecha_creacion<s.ingreso
      or o.fecha_creacion>s.salida or o.fecha_creacion>=a.fin) then
    raise exception 'Ocurrencias sin correspondencia de autor, zona, sesión o fecha';
  end if;
  if exists(select 1 from public.anotaciones n
    left join public.ocurrencias o on o.id=n.ocurrencia_id
    left join public.sesiones_turno s on s.id=n.sesion_id
    left join public.asignaciones_turno a on a.id=n.asignacion_id
    where o.id is null or s.id is null or a.id is null or n.usuario_id<>s.operador_id
      or n.zona_id<>s.zona_id or n.zona_id<>o.zona_id or n.asignacion_id<>s.asignacion_id
      or n.fecha_hora<s.ingreso or n.fecha_hora>s.salida or n.fecha_hora>=a.fin
      or n.fecha_hora<o.fecha_creacion or n.fecha_hora>=v_hasta::timestamptz
      or n.fecha_hora>o.fecha_finalizacion
      or (n.evento='seguimiento' and n.estado_resultante<>'pendiente')
      or (n.evento='finalizacion' and (n.estado_resultante<>'finalizada'
        or o.estado<>'finalizada' or n.usuario_id is distinct from o.finalizado_por
        or n.fecha_hora is distinct from o.fecha_finalizacion))) then
    raise exception 'Seguimientos o finalizaciones sin coherencia temporal o autoría';
  end if;
  if exists(select 1 from public.ocurrencias o where
      (select count(*) from public.anotaciones n where n.ocurrencia_id=o.id and n.evento='finalizacion')
        <>case when o.estado='finalizada' then 1 else 0 end
      or not exists(select 1 from public.anotaciones n where n.ocurrencia_id=o.id and n.evento='seguimiento')) then
    raise exception 'Falta seguimiento o anotación única de finalización';
  end if;
  if exists(select 1 from public.asignaciones_turno a join public.asignaciones_turno b on a.id<b.id
    and (a.operador_id=b.operador_id or a.zona_id=b.zona_id) and a.inicio<b.fin and b.inicio<a.fin) then
    raise exception 'Asignaciones superpuestas por operador o zona';
  end if;
  if (select count(*) from public.asignaciones_turno where
      inicio>=((v_hoy-1)+v_horas[3]) at time zone 'America/Lima')<>86
    or exists(select 1 from generate_series(-1,13) d cross join generate_series(1,3) t
      cross join generate_series(1,2) i where (d>=0 or t=3) and not exists (
        select 1 from public.asignaciones_turno a where a.operador_id=v_usuarios[i]
          and a.zona_id=v_zonas[i] and a.turno_id=v_turnos[t]
          and a.inicio=((v_hoy+d)+v_horas[t]) at time zone 'America/Lima'
          and a.fin=a.inicio+interval '8 hours')) then
    raise exception 'Programación incompleta para los catorce días de demostración';
  end if;
  v_actuales := array[(select count(*) from auth.users),(select count(*) from public.perfiles),
    (select count(*) from public.zonas),(select count(*) from public.reservorios),
    (select count(*) from public.turnos),(select count(*) from public.tipos_ocurrencia)];
  if v_actuales is distinct from v_catalogos then
    raise exception 'Cambió la cantidad de cuentas, perfiles o catálogos';
  end if;
  for v_i in 1..4 loop
    if not exists(select 1 from public.perfiles p join auth.users u on u.id=p.id
      where p.id=v_usuarios[v_i] and p.codigo_trabajador=v_codigos[v_i]
        and p.rol=v_roles[v_i] and p.activo and p.nombre_completo=v_nombres[v_i]) then
      raise exception 'Cuenta, perfil o código de trabajador alterado';
    end if;
  end loop;
  raise notice 'Historial preparado: 384 ocurrencias, 357 finalizadas, 27 pendientes. Período: % a % (exclusivo).',v_desde,v_hasta;
  raise notice 'Demostración: noche de % y catorce días desde %. Sin sesiones de demostración iniciadas.',v_hoy-1,v_hoy;
end;
$$;
set constraints all immediate;
commit;

-- Resultado de la carga.
select z.nombre as zona, count(o.id) as pendientes
from public.zonas z left join public.ocurrencias o
  on o.zona_id=z.id and o.estado='pendiente'
where z.nombre in ('Zona Centro','Zona Norte','Zona Sur')
group by z.nombre order by z.nombre;

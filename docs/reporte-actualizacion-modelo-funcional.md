# Reporte de actualización del modelo funcional 003.2

> Informe de la etapa 003.2. Las correcciones posteriores de continuidad, RLS, estados y resolución se documentan en [la revisión 003.3](reporte-revision-modelo-funcional.md); sus resultados reemplazan los de esta etapa para el candidato actual.

**Estado: implementación local preparada; PostgreSQL, concurrencia y build sin validación completa.** No se aplicó ninguna migración en Supabase, no se cargaron históricos, no se reinició ninguna base, no se crearon/eliminaron usuarios y no se hizo commit ni push.

La migración inicial permanece intacta. La compatibilidad con los datos remotos todavía **no está verificada**: no se accedió a Supabase. Si existen registros anteriores sin clasificación aprobada, la nueva migración se detiene de forma segura antes de alterar el modelo.

## 1. Resumen de cambios

Se prepara un cuaderno centrado en asistencia real y registros operativos, sin pantallas nuevas. Se reemplaza la dependencia de doble confirmación y relevo formal por seguimiento y finalización del operador dentro de una sesión autorizada. La información permanece en `ocurrencias` y `anotaciones`; los eventos y reportes son vistas, no otra copia de los registros.

| Entrega | Implementado en archivos | Verificado | Pendiente |
|---|---|---|---|
| Migración incremental y conservación | Sí, con preflight que falla cerrado | Inspección estructural local | Ejecutar en copia aislada con datos anteriores y correspondencias aprobadas |
| Sesiones, reglas y RLS | RPC, restricciones, índices y políticas | Lectura de código/guards | Prueba PostgreSQL y carreras reales |
| Capa servidor | API autenticada y validación de entradas | HTTP con mocks y comprobaciones locales | Integración con Auth/PostgREST reales después de migrar |
| Demo e históricos | Scripts separados y documentación | Comprobaciones de archivos | Ejecutar solo con autorización posterior |
| Interfaz web | No, fuera de alcance | No aplica | Etapa posterior |

## 2. Modelo funcional actualizado

Flujo: Auth → ingreso automático con programación vigente → registro común de actividad/incidencia → seguimientos o finalización → cierre explícito con pendientes heredables. Operador y zona se derivan en servidor/DB; fecha y hora se obtienen de PostgreSQL. El operador solo escribe en su propia sesión abierta y vigente. La salida puede registrarse tarde sin cambiar pendientes; no se exige esperar ocho horas.

- Turnos vigentes: Mañana 06:00–14:00, Tarde 14:00–22:00, Noche 22:00–06:00 del día siguiente, `America/Lima`.
- Actividades: apertura/cierre de válvula, operación de reservorio, verificación rutinaria, otros.
- Incidencias: fuga, falta de agua, presión, reservorio, otros; severidad baja/media/alta.
- Estados funcionales: pendiente/finalizada. No se reabren finalizados.
- Cierre: recibe IDs expresamente seleccionados; los omitidos no cambian; sin registros también es válido.
- Técnico/supervisor: consulta global; supervisor puede consolidar por operador; no se implementan observaciones ni confirmaciones.

Detalle y decisiones explícitas: [modelo funcional](modelo-funcional.md).

## 3. Modelo de datos actualizado

Once tablas físicas: diez conservadas y `sesiones_turno` nueva. Vistas `cuaderno_eventos` y `reporte_registros` con `security_invoker=true`; funciones de consulta y resumen respetan RLS. La programación y la asistencia son entidades separadas. FK compuestas impiden cruzar sesión, asignación, actor, zona y reservorio.

El reporte agrega registros, no eventos, para no contar dos veces los seguimientos. Admite todas las dimensiones solicitadas, evolución mensual y resolución media. Las estadísticas no se interpretan como productividad. El [modelo](modelo-funcional.md#datos-y-conservación) incluye diagrama y diccionario resumido.

## 4. Tablas conservadas, modificadas y nuevas

| Clasificación | Tablas | Cambio |
|---|---|---|
| Conservadas estructuralmente | `zonas`, `reservorios` | Políticas de lectura por zona |
| Modificadas | `perfiles` | Código ficticio opcional único |
| Modificadas | `turnos`, `tipos_ocurrencia` | Catálogos actuales separados de filas legadas; nombres por versión/categoría |
| Modificada por triggers, no estructura | `asignaciones_turno` | Validación prospectiva sin reescribir historial; filas inmutables |
| Modificada | `ocurrencias` | Sesión, categoría, motivo, severidad, finalizador, tiempo, evidencia de estado/tipo anterior |
| Modificada | `anotaciones` | Sesión y evento; autor original de cada nota intacto; historial inmutable |
| Conservadas de solo lectura para aplicación | `confirmaciones_cierre`, `relevos_turno` | Ya no se generan nuevas confirmaciones/relevos desde la API |
| Nueva | `sesiones_turno` | Ingreso y salida efectivos; una sesión por asignación y una abierta por operador/zona |

## 5. Funciones y políticas de seguridad

Nuevas mutaciones públicas: `iniciar_turno`, `registrar_registro`, `actualizar_registro`, `cerrar_turno`. Se conserva `rol_actual`; helpers nuevos centralizan sesión, finalización, lectura por zona y validación de programación. Cada función privilegiada fija `search_path=''`; los helpers de mutación no se conceden a `authenticated`.

Consulta: `consultar_turno`, `consultar_registros`, `consultar_cuaderno`, `resumen_registros`. Vistas y consultas son invoker. Se mantienen SELECT únicamente y RLS activa; no se añaden políticas de escritura directa ni DELETE. Las seis RPC antiguas permanecen como objetos, pero se revoca su ejecución para usuarios de aplicación: clientes antiguos deben migrar al nuevo contrato.

Operador consulta zonas asignadas actualmente o, sin asignación vigente, su última zona con ingreso. Técnico/supervisor consultan todas. Las asignaciones superpuestas anteriores se conservan; un inicio ambiguo se rechaza. Nuevas superposiciones por operador o zona se rechazan con bloqueo e intervalos semiabiertos. Un cierre inválido revierte salida, estados y anotaciones de su transacción.

La API usa JWT validado por Auth y clave publicable, sin `service_role`. No recibe ni confía en actor/zona/horas de cliente. Credenciales, errores internos y contenido de tokens no se registran ni exponen. Contrato: [API](api-cuaderno.md).

## 6. Conservación de datos existentes

1. La migración ya aplicada no cambia. No hay DROP TABLE, DROP CASCADE, desactivación de RLS ni borrado de filas.
2. Una tabla temporal `conversion_0032` debe incluir un tipo nuevo y severidad adecuada por cada ID anterior. Está vacía deliberadamente; si hay registros y no se completa, **aborta**. No es una carga histórica ni inventa clasificación.
3. `pendiente`/`en_atencion` pasan a `pendiente`; `solucionada_por_confirmar`/`cerrada` a `finalizada`. `estado_anterior` conserva el valor previo, `tipo_anterior_id` el catálogo anterior.
4. Para registros solucionados se exige exactamente una anotación de solución con fecha coincidente. Su usuario y fecha pasan a finalizador/fecha funcional; se conservan las fechas de solución/cierre previas y todas las confirmaciones. Sin evidencia inequívoca se detiene, no se atribuye a otra persona.
5. Registros legados no reciben ingreso/salida ni motivo inventados; `modelo_legacy` permite sesión/motivo nulos. Filas y horarios de los catálogos anteriores no se reescriben.
6. La conversión completa y los cambios de esquema van en una sola transacción bajo bloqueo de tablas. Requiere ventana de mantenimiento. Antes de aplicar, comparar conteos/IDs y exportaciones contra la copia; una transacción que aborta no debe dejar cambios parciales.

**Bloqueo de aplicación conocido:** falta inspeccionar y aprobar la correspondencia de los datos realmente existentes. El script es intencionalmente no aplicable sobre registros ambiguos. El preflight preparado es de solo lectura, pero tampoco se ejecutó remotamente.

## 7. Archivos creados y modificados

Creados:
- `supabase/migrations/20261203090000_modelo_funcional.sql`.
- `supabase/demo/preflight_modelo_funcional.sql`.
- `supabase/demo/configurar_demo_funcional.sql`.
- `supabase/demo/historial_doce_meses.sql`.
- `supabase/tests/modelo_funcional.sql`, `supabase/tests/concurrencia_modelo.sql`.
- `lib/cuaderno/auth.ts`, `lib/cuaderno/http.ts`, `app/api/cuaderno/route.ts`.
- `tests/cuaderno.test.mjs`, `tests/functional-model.test.mjs`.
- `docs/modelo-funcional.md`, `docs/api-cuaderno.md`, `docs/demostracion-modelo-funcional.md`, este reporte.
- `odd/tasks/actualizacion-modelo-funcional.md` (seguimiento; sin commits por restricción expresa).

Modificados: `tests/database.test.mjs` (comprobar migración inicial por nombre sin prohibir posteriores), `supabase/tests/reglas.sql` y `docs/pruebas-base-datos.md` (aviso de modelo legado), `README.md` (rutas actuales y advertencia de no reaplicar etapa inicial).

Preservados: migración inicial, `seed.sql`, scripts originales de demo, cuentas, configuración y dependencias. `odd/tasks/base-datos.md` ya existía sin seguimiento antes de esta tarea y no se sobrescribió.

## 8. Resultados de pruebas

La primera ejecución enfocada observó RED por archivos nuevos aún inexistentes. Después, diez casos HTTP con mocks y cuatro guards estructurales pasaron. `npm run typecheck` pasó en la comprobación preliminar.

| Comando / comprobación | Resultado final |
|---|---|
| `npm test` | PASS: 29/29, exit 0; incluye dos regresiones propuestas por verificador independiente |
| `npm run lint` | PASS, exit 0 |
| `npm run typecheck` | PASS en comprobación preliminar y final, exit 0 |
| `npm run build` | FALLÓ, exit 1, en copia aislada: Turbopack no pudo abrir puerto local (`Operation not permitted`, procesando `app/globals.css`); mismo fallo al reintentar con escalación |
| `git diff --check` | PASS, exit 0 |
| Verificación independiente HTTP | 18 probes PASS con Supabase simulado; spot check repetido por el padre, exit 0 |
| SQL secuencial | NO ejecutado: PostgreSQL/psql no disponible; Docker sin daemon accesible |
| Concurrencia real | NO ejecutada; protocolo de dos conexiones preparado |
| Históricos y reportes sobre DB | NO ejecutados; script y aserciones preparados |
| Integración Auth/RPC/RLS real | NO ejecutada; mocks no prueban políticas PostgreSQL |

La verificación independiente no encontró un bloqueo funcional reproducible por los probes HTTP, pero calificó S2–S5 como no verificados extremo a extremo y S6 como parcial por falta de PostgreSQL/build. No se declara aprobación de la migración. La compilación falló al abrir un puerto local; no se demostró un defecto nuevo del código, y no se alteró configuración de Next para ocultarlo. Debe repetirse `npm run build` en un entorno que permita ese proceso local. No hubo instalación de dependencias, ni acceso remoto, ni cambio de permisos persistentes.

Incidentes de ejecución: un primer reintento de build apuntó al directorio padre de la copia y devolvió ENOENT (sin `package.json`); se corrigió una vez al subdirectorio `repo`, donde se reprodujo el fallo de puerto. El verificador corrigió una vez su loader temporal antes de obtener los 18 probes PASS. El primer guard estructural de históricos confundió «45 minutes» con «5 minutes»; se corrigió el límite de palabra y volvió a pasar. Estos fallos no se contabilizan como comprobaciones exitosas.

Las pruebas originales de clientes y healthcheck permanecen para proteger su comportamiento previo. No se modificó su implementación compartida. Los guards de SQL son de texto: **no prueban sintaxis ejecutable, integridad, rollback ni seguridad efectiva**. La suite SQL nueva cubre inicio/cierre, duplicados, zona, ausencia de sesión, pendientes heredados, finalización, cierre vacío, atomicidad, historial, noche y roles. Su ejecución sigue pendiente.

## 9. Instrucciones para aplicar la migración

**No aplicar todavía.** Tras revisión y autorización posterior:

1. Verificar destino, versión PostgreSQL 15+, copia de seguridad y restauración en instancia aislada.
2. Ejecutar el preflight de lectura; revisar los datos anteriores y completar correspondencias explícitas. Si cualquier dato no admite transformación segura, detenerse y reportar IDs/motivos sin exponer información personal.
3. Probar la migración completa y la conservación en la copia; ejecutar la suite SQL nueva con `ON_ERROR_STOP`.
4. Aprobar ventana de mantenimiento por bloqueos y cambio de contrato de RPC/catálogos.
5. Ejecutar **solo la migración nueva**, completa, como administrador. No volver a aplicar la inicial, resetear ni ejecutar fragmentos tras un fallo. Revalidar RLS, conteos, referencias, estados y consultas.
6. La recuperación tras COMMIT depende de la copia y del plan revisado; no se proporciona un down destructivo automático.

Procedimiento detallado: [demostración](demostracion-modelo-funcional.md).

## 10. Instrucciones para cargar históricos

**No cargar todavía.** Después de migrar y validar, revisar y autorizar por separado el proyecto ficticio y la carga. Preparar códigos/programación con `configurar_demo_funcional.sql`, manteniendo las cuatro cuentas. La preparación programa dos operadores en zonas distintas y no modifica asignaciones anteriores.

Ejecutar manualmente `historial_doce_meses.sql` con una cuenta administradora en una sola transacción. Genera 120 sesiones, 24 sin registros y 384 registros en los doce meses completos anteriores; variedad de zonas/actores/tipos/estados/severidades y seguimientos heredados limitados al propio lote. Los IDs deterministas detectan repetición y colisiones; no se sobrescriben datos existentes. Constraints/triggers permanecen activos. No se ejecuta automáticamente desde npm, seed o migración.

Después, verificar conteos mensuales, ausencia de fechas futuras, coherencia de sesión/actor/zona, finalizador/fecha, estados, resolución y resultados bajo cada rol. Las credenciales de conexión se gestionan fuera del repositorio, nunca se pegan en documentos ni historial de terminal.

## 11. Limitaciones y riesgos

- **Risk: items 1, 2, 3, 4:** transformación persistida, permisos/RLS, retirada de RPC/contratos de catálogos y concurrencia. La verificación independiente HTTP/estática se realizó; PostgreSQL y concurrencia reales siguen pendientes antes de considerar el modelo listo para aplicar.
- Estado real de Supabase y clasificación anterior desconocidos. Sin correspondencias completas la migración se bloquea deliberadamente.
- Programaciones antiguas solapadas pueden impedir preparar la demo en las mismas fechas; escoger otro rango sin borrar historial.
- Una sesión cerrada no se reinicia en la misma asignación. El cierre tardío solo registra salida si no se solicitan nuevas finalizaciones.
- Login por código evaluado pero no implementado; correo/contraseña y cuatro cuentas actuales se mantienen. Código no es secreto ni credencial suficiente.
- No hay UI ni integración real de sesión del navegador en esta etapa; la API exige bearer explícito.
- Resolución media usa finalización menos creación, no horas laborales; incluye categorías según filtros. Meses ausentes se completan con cero en el consumidor, no en almacenamiento.
- Engram no resolvió identidad por `repository_binding_unavailable`; espejo de seguimiento pendiente. El archivo local es la fuente; no se inventó proyecto ni session_id.
- Revisión nativa RDD desactivada globalmente, confirmado con comando read-only; no se cambió esa preferencia ni se inició ciclo de consentimiento.

## 12. Estado de Git

Base observada: `dcaccceef0baf1f0510d78aa71f031ce5a0b3598`, rama `main`. Al inicio únicamente `odd/` aparecía sin seguimiento. Cambios actuales permanecen locales y sin staging; no hay commit ni push de esta tarea. La migración inicial no forma parte del diff. `git diff --check` pasó. No se modificaron `package.json`, el lockfile, `seed.sql` ni la migración inicial. Estado local:

```text
M README.md
M docs/pruebas-base-datos.md
M supabase/tests/reglas.sql
M tests/database.test.mjs
?? app/api/cuaderno/
?? lib/cuaderno/
?? docs/api-cuaderno.md
?? docs/demostracion-modelo-funcional.md
?? docs/modelo-funcional.md
?? docs/reporte-actualizacion-modelo-funcional.md
?? odd/ (incluye archivo previo base-datos.md y nuevo seguimiento 003.2)
?? supabase/demo/configurar_demo_funcional.sql
?? supabase/demo/historial_doce_meses.sql
?? supabase/demo/preflight_modelo_funcional.sql
?? supabase/migrations/20261203090000_modelo_funcional.sql
?? supabase/tests/concurrencia_modelo.sql
?? supabase/tests/modelo_funcional.sql
?? tests/cuaderno.test.mjs
?? tests/functional-model.test.mjs
```

## Próximo paso

Revisar este reporte y las decisiones de conversión/lectura por zona. Después, autorizar un entorno PostgreSQL aislado para probar migración, preservación, SQL y concurrencia. La autorización para ejecutar en Supabase y cargar históricos debe ser explícita y posterior; no está implícita en esta entrega.

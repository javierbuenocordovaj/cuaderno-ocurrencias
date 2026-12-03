> Documento del modelo inicial. Para 003.2 consultar `demostracion-modelo-funcional.md` y `supabase/tests/modelo_funcional.sql`; no ejecutar esta suite antigua después de la nueva migración.

# Pruebas de PostgreSQL y concurrencia

**Estado: preparadas, NO ejecutadas.** Requieren un proyecto de demostración verificado, migración, semilla y cuatro cuentas de Auth. No ejecutar sobre datos reales. Las pruebas Node solo inspeccionan texto; no sustituyen estas pruebas.

## Prueba secuencial (SQL Editor)

1. Confirmar el proyecto y el entorno de demostración.
2. Crear las cuentas y ejecutar `supabase/demo/configurar_cuentas.sql`.
3. Pegar **todo** `supabase/tests/reglas.sql` en una única ejecución como `postgres`.
4. Esperar `OK: pruebas secuenciales; transacción revertida al terminar` y `ROLLBACK`. Cualquier excepción implica fallo, no éxito parcial.
5. Si la herramienta detiene el envío tras un error y mantiene la sesión, ejecutar `ROLLBACK;` antes de repetir. No omitir aserciones para obtener un resultado verde.

El script utiliza las identidades de las cuatro cuentas solo dentro de la sesión SQL; no obtiene contraseñas ni tokens, ni crea filas en `auth.users`. Las asignaciones ficticias de prueba cubren la hora actual, por lo que no depende de estar el 5 de diciembre. Sus inserciones y cambios se revierten. La demostración breve utiliza asignaciones ficticias solapadas con un ancla explícita, sin alterar el catálogo ni las validaciones de vigencia.

| Caso | Comprobación / resultado esperado |
| --- | --- |
| Integridad | FK de zona inexistente, reservorio cruzado, creador ajeno y asignación de nota cruzada fallan con `23503` |
| Lectura global | Operador y técnico consultan otras zonas; joins de perfiles conservan nombres de creadores, anotadores y confirmantes |
| Asignaciones RLS | Operador consulta entrante de su zona, pero no asignación ajena de otra zona; conserva lectura de sus asignaciones; sin perfil no consulta |
| Sucesor del relevo | Rechaza saltar una asignación intermedia y rechaza dos candidatos con el mismo inicio; no se elige un UUID arbitrario |
| Escritura por zona | Asignación ajena, vencida y futura fallan con `42501` |
| Identidad y rol | Cambiar rol, eliminar registros, cambiar estado, insertar confirmación y llamar auxiliar privado fallan con `42501` |
| Registro | Sin reservorio y con reservorio válido; autor y fecha controlados por servidor |
| Seguimiento | Nota cambia a en_atencion y conserva responsable, asignación y contenido |
| Solución | Nota de solución fija fecha, no cierra y conserva notas anteriores |
| Confirmaciones | Operador rechazado, ambos órdenes técnico/supervisor, una fila por rol; duplicado falla |
| Relevo | Copia incluye registros y notas; entrega repetida y recepción repetida fallan; saliente no recibe |
| Corte | Registrar solución después de entregar no cambia la copia entregada |
| Acceso | Identidad sin perfil no lee ni confirma; `anon` no lee ni ejecuta RPC |

## Pruebas concurrentes (dos conexiones independientes)

SQL Editor puede usar sesiones agrupadas o no conservar transacciones entre ejecuciones. Para esta prueba usar **dos conexiones PostgreSQL persistentes** de un proyecto de demostración autorizado (por ejemplo, dos terminales `psql`). No pegar una contraseña en archivos, historial o documentación. No se ha instalado ni configurado ningún cliente en esta tarea.

Preparación manual: disponer de una ocurrencia ficticia `solucionada_por_confirmar`, sin confirmaciones, y copiar su UUID y los UUID del técnico y supervisor desde el proyecto propio. Reemplazar los marcadores de abajo; **no son valores SQL ejecutables hasta sustituirlos**. Las cuentas deben tener sus roles activos. Las pruebas dejan registros ficticios; usar un proyecto desechable, sin borrar datos operativos.

### A. Dos roles cierran exactamente una vez

Conexión A:

```sql
begin isolation level read committed;
set local role authenticated;
select set_config('request.jwt.claim.sub', '<UUID_TECNICO>', true);
select public.confirmar_cierre('<UUID_OCURRENCIA>');
-- No hacer COMMIT todavía: mantiene los bloqueos.
```

Conexión B, mientras A sigue abierta:

```sql
begin isolation level read committed;
set local role authenticated;
select set_config('request.jwt.claim.sub', '<UUID_SUPERVISOR>', true);
select public.confirmar_cierre('<UUID_OCURRENCIA>');
-- Debe esperar el bloqueo de A, no devolver un resultado prematuro.
```

En A: `COMMIT;`. B debe devolver `cerrada`; en B: `COMMIT;`.

Lectura de verificación como administrador:

```sql
select estado, fecha_solucion, fecha_cierre from public.ocurrencias where id = '<UUID_OCURRENCIA>';
select rol_confirmante, count(*) from public.confirmaciones_cierre
where ocurrencia_id = '<UUID_OCURRENCIA>' group by rol_confirmante;
```

Esperado: una ocurrencia cerrada, fecha de cierre no anterior a solución y una fila por cada rol. Repetir con **otra ocurrencia ficticia** invirtiendo A y B.

### B. Dos confirmaciones del mismo rol

Repetir A/B sobre otra ocurrencia solucionada sin confirmaciones, usando el UUID del técnico en ambas sesiones. Al confirmar A, B debe fallar con `23505`. En B ejecutar `ROLLBACK;`. Debe quedar una sola confirmación y el estado `solucionada_por_confirmar`.

### C. Relevo y escritura simultáneos

Usar dos operadores de una zona con asignaciones explícitas vigentes que se solapen (como noche/mañana), con saliente/entrante válidos según el diseño. Para una prueba fuera de los horarios de demostración, el administrador puede crear **nuevas asignaciones ficticias** con fechas completas que cubran la hora actual; no modificar las históricas.

1. A: `BEGIN; SET LOCAL ROLE authenticated;` y fijar `request.jwt.claim.sub` al saliente. Ejecutar `entregar_relevo('<ASIGNACION_SALIENTE>','<ASIGNACION_ENTRANTE>','Prueba concurrente')`; conservar UUID y no confirmar todavía.
2. B: iniciar transacción como operador con asignación de esa zona; ejecutar `registrar_anotacion('<OCURRENCIA_PENDIENTE>','<SU_ASIGNACION>','Nota posterior al corte')`. Debe esperar.
3. A: `COMMIT;`. B termina y luego `COMMIT;`.
4. La nota nueva debe estar en `anotaciones`, pero **no** en `relevos_turno.contenido`. Su fecha debe ser posterior o igual al corte (la secuencia de bloqueo es la garantía si el reloj empata).
5. El entrante llama `recibir_relevo(UUID)` con su identidad; una segunda recepción concurrente debe esperar y fallar sin cambiar `fecha_recepcion` ni `contenido`.
6. Repetir escritura primero y entrega después con un par de asignaciones nuevo: la nota ya confirmada debe estar incluida en la copia.

### D. Aislamiento no compatible

```sql
begin isolation level repeatable read;
set local role authenticated;
select set_config('request.jwt.claim.sub', '<UUID_OPERADOR>', true);
select public.registrar_ocurrencia('<ASIGNACION_VIGENTE>', '<TIPO>', 'Lugar ficticio', 'Prueba');
-- Esperado: 25001, Se requiere aislamiento READ COMMITTED.
rollback;
```

## Casos manuales adicionales

- Desactivar un perfil mediante administración confiable y verificar que su sesión no lee registros ni escribe; reactivarlo solo si corresponde a la demostración. No ejecutar esta prueba sobre cuentas reales.
- Probar exactamente el inicio/fin de una asignación en una sesión controlada: inicio incluido, fin excluido. No cambiar el reloj del equipo ni fechas de hechos históricos.
- Ejecutar los ejemplos de dashboard del diseño como operador, técnico y supervisor; deben respetar RLS. No hacerlo como propietario y tomarlo como prueba de permisos.
- Confirmar que no se puede añadir seguimiento o solución una vez solucionada/cerrada y que el relevo conserva las notas y confirmaciones que existían al entregar.
- Consultar relaciones y políticas tras aplicar; comprobar RLS en las diez tablas y ausencia de permisos directos INSERT/UPDATE/DELETE/TRUNCATE para usuarios de aplicación.

Registrar fecha, proyecto de demostración, versión PostgreSQL, comando, resultado, SQLSTATE y datos persistidos tras cada prueba. Nunca publicar credenciales en las evidencias.

## Demostración en cinco minutos

Seguir [el orden de SQL Editor y ajuste de ventanas](./demostracion-cinco-minutos.md). El recorrido es opcional, confirma registros ficticios y requiere asignaciones nuevas para repetir el relevo. La prueba `reglas.sql`, en cambio, revierte sus datos y puede repetirse.

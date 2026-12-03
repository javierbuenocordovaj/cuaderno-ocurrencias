# Ajustes finales y demostración en cinco minutos

**Migración inicial actualizada, NO aplicada.** Se mantienen diez tablas, RLS y todas las validaciones; sin dependencias nuevas, interfaces, commits ni push.

## 1. Cambios realizados

- Se amplió la lectura de perfiles para identificar por nombre a responsables de ocurrencias, anotaciones, confirmaciones y relevos.
- Se amplió la lectura de asignaciones para localizar al entrante de la zona actual del operador.
- `entregar_relevo` exige el sucesor cronológico inmediato y único: no basta elegir cualquier asignación posterior que se solape.
- Se prepararon dos asignaciones ficticias solapadas y un recorrido completo con las cuatro cuentas.

Se edita `20261201090000_cuaderno_ocurrencias.sql`, sin crear una migración adicional, porque aún no se ha aplicado. Si alguien la aplica antes de usar estos ajustes, detenerse: no volver a ejecutar la migración inicial sobre ese esquema.

## 2. Políticas de seguridad modificadas

| Política | Lectura permitida | Protección conservada |
| --- | --- | --- |
| `perfiles_lectura` | Un lector autenticado con perfil activo consulta el directorio: id, nombre, rol y actividad; también responsables históricos inactivos | No concede INSERT, UPDATE ni DELETE. No expone contraseñas, emails de Auth o secretos. Nadie cambia su propio rol |
| `asignaciones_turno_lectura` | Operador activo: sus propias asignaciones y las no finalizadas de las zonas donde tiene una asignación propia vigente. Técnico/supervisor activos: todas | No permite cambiar ni crear programación. Leer la asignación entrante no permite actuar por ese operador |

Sin perfil activo no hay lectura. `anon` sigue sin acceso. Se acepta leer el rol como parte del directorio, pero nunca modificarlo desde la aplicación.

El auxiliar `cuaderno_privado.zonas_operador_vigentes()` usa `auth.uid()`, `SECURITY DEFINER` y `search_path=''`; no recibe otro usuario como parámetro. Evita que la política consulte recursivamente su misma tabla. Solo devuelve las zonas actuales del propio operador; se revoca ejecución a PUBLIC/anon y se concede a authenticated para evaluar RLS. No exponer el esquema privado en Data API.

El sucesor es la asignación de **menor inicio mayor que el inicio saliente en la misma zona**. Si dos asignaciones comparten ese inicio, o se elige una posterior saltando la primera, se rechaza con `22023`. Además siguen exigiéndose otro operador activo, turno distinto, fin posterior y ausencia de hueco entre intervalos. No se salta silenciosamente una asignación incompatible: el administrador debe corregir la programación futura, no el historial.

## 3. Preparación del escenario de demostración

### Cuentas y fecha/hora

Crear en Auth las cuatro cuentas ficticias, sin insertar usuarios por SQL:

- `operador.manana@example.com` → operador.
- `operador.tarde@example.com` → operador.
- `tecnico@example.com` → tecnico.
- `supervisor@example.com` → supervisor.

Elegir las contraseñas únicamente en el Dashboard. Los perfiles se resuelven por las cuentas ya existentes. No hay inicio de sesión implementado; el guion SQL es una simulación controlada de identidades en un entorno ficticio, no una prueba de login.

**Antes de presentar**, editar esta misma línea en `configurar_cuentas.sql` y `recorrido_cinco_minutos.sql`:

```sql
v_inicio_demo timestamptz := timestamptz '2026-12-05 10:00:00-05';
```

Sustituir fecha y hora por el inicio real previsto de la sesión, conservando el desplazamiento `-05` de `America/Lima`. Ejemplo con ancla 10:00:

| Asignación ficticia | Inicio | Fin |
| --- | --- | --- |
| Operador de mañana / saliente | 09:50 (ancla −10 min) | 10:20 (ancla +20 min) |
| Operador de tarde / entrante | 09:55 (ancla −5 min) | 10:30 (ancla +30 min) |

Ambos están vigentes durante 10:00–10:05 y el entrante comienza/termina después del saliente. Las etiquetas Mañana/Tarde no fuerzan las horas del catálogo: estas son **asignaciones ficticias explícitas**, no una programación real. El catálogo conserva 04:30–13:00, 13:00–21:30 y 21:30–06:00.

Ejecutar la configuración antes del inicio. El recorrido exige ejecutarse dentro de esos cinco minutos y cada RPC vuelve a comprobar la vigencia real. Si la presentación se retrasa, elegir una ventana nueva y actualizar **ambos scripts**; no desactivar validaciones ni cambiar el reloj.

Para ensayar otra vez se necesita otro par de asignaciones: un relevo por asignación es la regla real. Elegir una ventana sin asignaciones con inicio intermedio o empatado. Por ejemplo, un ancla al menos diez minutos posterior a la anterior evita cruzarse con los inicios de ese par; revisar igualmente otras asignaciones de la zona. La configuración aborta si detecta conflicto. Nunca borrar relevos ni modificar fechas históricas para repetir la demo.

### Guion de cinco minutos

Ejecutar **completo en una sola ejecución** `recorrido_cinco_minutos.sql`; no separar bloques entre sesiones de SQL Editor. El SQL dura segundos, sin esperas artificiales: los cinco minutos son el tiempo de explicación del recorrido.

| Minuto | Qué explicar / mostrar |
| --- | --- |
| 0 | Operador de mañana registra una ocurrencia pendiente sin reservorio |
| 1 | Registra seguimiento; consulta nombre/asignación del entrante y entrega la copia inmutable |
| 2 | Operador de tarde confirma recepción global y registra la solución |
| 3 | Técnico confirma; todavía no cierra con un solo rol |
| 4 | Supervisor confirma; queda cerrada, con nombres de ambos responsables |

El script usa `SET LOCAL ROLE authenticated` antes de cualquier escritura operativa y cambia únicamente el claim de identidad simulado. Esto requiere al administrador del proyecto para la demostración SQL; no es una función accesible al cliente ni una excepción añadida a la seguridad. No ejecutar sobre datos reales ni copiar este mecanismo a la aplicación.

El resultado final debe mostrar `cerrada`, dos notas con sus nombres, dos confirmaciones con nombres, recepción del relevo y `estado_entregado=en_atencion`. Esa diferencia demuestra que el relevo conserva lo entregado aunque luego se cierre la ocurrencia.

El recorrido **hace COMMIT de registros ficticios**. Si falla, toda su transacción se revierte; si la sesión queda abortada ejecutar `ROLLBACK;`. La prueba `reglas.sql` es distinta: siempre termina con `ROLLBACK` cuando pasa.

## 4. Archivos modificados

- Migración inicial: políticas, auxiliar RLS y validación del sucesor inmediato.
- `supabase/demo/configurar_cuentas.sql`: ancla con fecha/hora, ventanas solapadas y detección de programación conflictiva.
- `supabase/demo/recorrido_cinco_minutos.sql`: nuevo guion SQL opcional completo.
- `supabase/tests/reglas.sql`: nombres mediante joins, visibilidad de entrante, aislamiento de otra zona, escrituras denegadas y sucesores inválidos/ambiguos.
- `tests/database.test.mjs`: tres comprobaciones estructurales nuevas; no ejecutan PostgreSQL.
- `README.md`, `docs/diseno-base-datos.md`, `docs/pruebas-base-datos.md` y `docs/reporte-base-datos.md`: políticas y recorrido actualizados.
- `odd/tasks/base-datos.md`: registro local de los ajustes y sus límites.

## 5. Resultados reales de las verificaciones

| Verificación de estos ajustes | Resultado observado |
| --- | --- |
| Nuevas comprobaciones estructurales | RED inicial: 3 fallos; después GREEN, 6/6 estructurales correctas |
| `npm test` | 13/13 correctas: 7 de aplicación y 6 estructurales de base de datos |
| `npm run lint` | Correcto |
| `npm run typecheck` | Correcto |
| `git diff --check` | Correcto |
| Revisión independiente de los ajustes | Sin defectos concretos en inspección y sondeos estructurales; sin ejecución PostgreSQL |
| PostgreSQL, RLS real, recorrido y concurrencia | No ejecutados: sin runner PostgreSQL local y sin aplicación remota autorizada |
| Build y HTTP | No repetidos: solo cambian SQL, pruebas y documentación; en la preparación anterior fallaron por restricciones de puertos (`EPERM`) |

No se presentan expresiones regulares como prueba de ejecución SQL. La comparación diferencial funcional anterior/nuevo tampoco es ejecutable sin PostgreSQL; se conservan los casos previos en `reglas.sql` y se añaden los casos nuevos sin afirmar que pasaron en Supabase. Las fuentes de aplicación, clientes, pruebas existentes y lockfile permanecen intactos.

Risk: item 2 (lectura RLS), item 4 (selección concurrente del relevo); la verificación independiente no sustituye las pruebas PostgreSQL.

## 6. Orden exacto de ejecución de los scripts

**Son instrucciones para ejecución posterior por el estudiante; no se ejecutó SQL remoto en esta tarea.**

1. Seleccionar el proyecto **de demostración** correcto en Dashboard. Verificar nombre, organización y referencia. Abrir SQL Editor como `postgres`.
2. Ejecutar completo `supabase/demo/preflight.sql` (solo lectura). Si existen tablas, esquema privado o funciones propuestas, detenerse y comparar; no borrar objetos para forzar la aplicación.
3. Si el inventario es compatible y se decide aplicar, ejecutar completo `supabase/migrations/20261201090000_cuaderno_ocurrencias.sql`, **una sola vez**. Esperar éxito de la transacción; ante error, no ejecutar fragmentos ni continuar con la semilla.
4. Ejecutar completo `supabase/seed.sql`. Verificar 3 zonas, 6 reservorios, 3 turnos y 6 tipos. Conservar el registro de migración; SQL Editor no actualiza automáticamente el historial de Supabase CLI.
5. En Authentication → Users crear las cuatro cuentas anteriores. Confirmar administrativamente esos correos ficticios si la instancia lo permite; no desactivar globalmente la seguridad de Auth ni esperar emails de `example.com`.
6. Ajustar `v_inicio_demo` en los **dos** scripts a la misma fecha/hora completa. Ejecutar completo `supabase/demo/configurar_cuentas.sql` antes de esa ventana. Si detecta programación incompatible, elegir otra ventana; no modificar historial. Revisar el resultado/NOTICE con los UUID.
7. Ejecutar completo `supabase/tests/reglas.sql` en una sola ejecución. Esperar el resultado `OK` y `ROLLBACK`. Las fixtures usan zonas independientes, no consumen el relevo de la demo. Si hay excepción, registrar el SQLSTATE; no asumir éxito.
8. Durante los cinco minutos desde el ancla, ejecutar completo `supabase/demo/recorrido_cinco_minutos.sql`. Verificar el resultado final y `COMMIT`. Si falla no continuar por fragmentos; ejecutar `ROLLBACK;` si la sesión sigue abortada y resolver el error.
9. En otro ensayo autorizado, realizar las pruebas de dos conexiones de `docs/pruebas-base-datos.md`. Un recorrido secuencial no demuestra concurrencia.

Conservar RLS habilitado en las diez tablas y `cuaderno_privado` fuera de esquemas API. No solicitar, publicar ni copiar claves administrativas al repositorio.

## 7. Tareas pendientes

- Aplicar la migración únicamente cuando el estudiante decida hacerlo sobre el proyecto verificado; **no se aplicó ahora**.
- Ejecutar pruebas SQL, lectura real bajo RLS, cinco minutos y concurrencia; registrar resultados verdaderos.
- Ajustar la ventana al horario real de la presentación y ensayar con un par nuevo si ya se usó el relevo.
- Mantener interfaces y login fuera de esta tarea.

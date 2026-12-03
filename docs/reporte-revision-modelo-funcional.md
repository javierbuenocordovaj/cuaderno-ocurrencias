# Revisión final del modelo funcional — 003.3

**Migración corregida en archivos locales; no aplicada en Supabase.** No se modificó la migración inicial, no se desactivó RLS y no se hizo commit/push. El estado remoto (respaldo, limpieza y tablas vacías) fue informado por el usuario y no se verificó ni modificó remotamente.

## Correcciones

| Problema | Corrección |
|---|---|
| Turno olvidado bloqueaba al sucesor | `cierre_administrativo` separado de `salida`. Al iniciar, se liberan solo sesiones vencidas que ocupan al operador o la zona destino. Pendientes y autores intactos; salida real permanece desconocida (`NULL`). También funciona al cambiar de zona. |
| Perfil inactivo podía leer su propia fila | Todas las ramas de `perfiles_lectura` exigen solicitante activo. La API responde 403 si RLS oculta el perfil, sin consultar zonas ni RPC. |
| Seguimiento mostraba solo el estado presente | `cuaderno_eventos` expone `estado_historico` (estado resultante inmutable de cada anotación) y `estado_actual`. `state` filtra el actual. El vencimiento administrativo es distinto del evento de salida real. |
| Resolución incluía actividades | La media solo usa `categoria='incidencia' AND estado='finalizada'`; sin ellas devuelve `NULL`, no cero. |

**Simplicidad y límite:** no hay cron, nueva pantalla, confirmaciones ni privilegios extra. El vencimiento se detecta al siguiente inicio autorizado. Una sesión vigente no se libera; una ya liberada administrativamente no admite registrar después una salida normal. No se inventa la hora que el operador omitió.

## Compatibilidad

Revisión estática de la migración inicial y la nueva: se mantienen tablas, IDs, FKs originales, tipos de parámetros y objetos RPC antiguos (sin ejecución para la aplicación). Las FK nuevas de sesiones incluyen asignación/zona/operador y apuntan a claves únicas existentes o definidas antes de usarlas. Se reemplazan únicamente las restricciones de estados y nombres que cambia el nuevo modelo; las restricciones temporales originales permanecen. La consulta del diario se adaptó a `estado_actual`; las ramas UNION mantienen estructura compatible entre sí.

Se corrigió además una incompatibilidad real del borrador: `conversion_0032` era temporal y declaraba FK hacia `public.ocurrencias`, permanente. [PostgreSQL 15 prohíbe ese cruce](https://www.postgresql.org/docs/15/sql-createtable.html). Se retiró solo esa FK temporal y se valida explícitamente que cada ID exista, dentro del bloqueo/transacción y antes del DDL persistente; la FK temporal hacia el catálogo temporal permanece válida.

El preflight de conversión permanece: si las tablas están vacías, no requiere correspondencias; si aparece un registro anterior sin clasificación aprobada, aborta. No se quitaron salvaguardas basándose en un estado remoto no inspeccionado. **La compatibilidad ejecutable con PostgreSQL aún requiere prueba en una copia aislada.**

## Regresiones y archivos

- `supabase/migrations/20261203090000_modelo_funcional.sql`: continuidad, índices de sesiones activas, guardas, RLS, vista y promedio.
- `lib/cuaderno/auth.ts`: rechazo 403 de perfil invisible por RLS.
- `supabase/tests/modelo_funcional.sql`: sesiones vencidas por operador y zona, pendientes preservados, turno vigente no liberado, ausencia de salida ficticia, perfiles inactivos de los tres roles, histórico/actual, promedio sin actividades y FK cruzadas.
- `supabase/tests/concurrencia_modelo.sql`: protocolo de ingresos simultáneos con sesiones vencidas y cambio de zona.
- `tests/functional-model.test.mjs`, `tests/cuaderno.test.mjs`: guards estructurales y regresión HTTP.
- `docs/modelo-funcional.md`, `docs/api-cuaderno.md`, `docs/demostracion-modelo-funcional.md`: contrato corregido; reporte 003.2 enlazado como antecedente.
- `odd/tasks/actualizacion-modelo-funcional.md`: S7 y evidencia de seguimiento; sin commits.

Los INSERT de `configurar_demo_funcional.sql` e `historial_doce_meses.sql` siguen siendo compatibles: no dependen de la columna antigua `estado` del diario, sus sesiones con salida real ficticia no requieren cierre administrativo y el agregado usa la función corregida. No se ejecutaron ni se cambiaron para introducir excepciones de seguridad.

## Resultados

| Comprobación | Resultado |
|---|---|
| RED → GREEN enfocado | 4 guards fallaron antes de sus correcciones SQL; 1 HTTP falló antes de corregir 403. Después: 5/5 casos 003.3 PASS. No equivale a ejecutar SQL. |
| `npm test` | PASS, 34/34; exit 0 |
| `npm run lint` | PASS, exit 0 |
| `npm run typecheck` | PASS, exit 0 |
| `npm run build` | FALLÓ en copia aislada, exit 1: Turbopack no pudo abrir un puerto local (`Operation not permitted`); reintento escalado con el mismo resultado. No se demostró defecto nuevo del código. |
| `git diff --check` | PASS, exit 0 |
| Verificación independiente | 4 probes HTTP de perfil PASS (mocks), repetidos por el padre. Revisión estática y revalidación acotada del fixture corregido; no es prueba PostgreSQL. |
| SQL / RLS real / concurrencia | **NO ejecutados**: no hay PostgreSQL/psql/Supabase CLI disponible en este entorno. |

El verificador encontró un conflicto entre fixtures: dos asignaciones del mismo operador reutilizaban −24h..−16h. Se movió el fixture de cierre tardío a −48h..−40h y se añadió una aserción de no superposición; la revalidación estática confirmó la corrección. No se afirma haber reproducido ese fallo en PostgreSQL. La migración inicial se comparó con `dcaccce` y sigue intacta. Sin staging, commit ni push.

## Limitaciones y revisión

El usuario informó una compilación exitosa en su entorno; esta ejecución del agente sigue bloqueada por el puerto local de Turbopack. Repetir el build en un entorno que permita ese proceso. No se cambiaron configuraciones ni dependencias para ocultar el fallo.

No declarar esta migración validada sobre PostgreSQL por pasar pruebas de texto o mocks. Pendiente ejecutar la suite transaccional, comprobar restricciones/FKs y ensayar dos conexiones en una copia aislada. Ningún dato ni usuario fue eliminado en esta tarea. La aplicación de migración e históricos requiere autorización posterior.

Risk: items 1, 2, 3, 4 (modelo persistido, RLS, columnas del diario y concurrencia). RDD continúa desactivado globalmente; no se cambió esa preferencia. Engram sigue sin identidad canónica conocida; seguimiento local, espejo pendiente.

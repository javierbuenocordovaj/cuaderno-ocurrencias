# Optimización de consultas — 008.1.1

**Implementado localmente; migración sin aplicar y funcionamiento real pendiente del usuario.** Historial paginado/buscable y detalle por ID en PostgreSQL, sin descargar conjuntos completos en Next.js. No se cambia la interfaz ni se optimiza autenticación, dashboard u operaciones.

## 1. Solución y contrato

- `consultar_historial_pagina(jsonb,text,integer)`: aplica los filtros existentes y búsqueda, cuenta exactamente, ajusta página fuera de rango y selecciona con `LIMIT 20 OFFSET`. Orden `fecha_creacion DESC, id DESC`. Sin coincidencias devuelve `total=0`, `page=1`, `records=[]`.
- La sentencia SQL comparte una base materializada de IDs/fechas entre conteo y selección. Los detalles de las filas se recuperan solo para esos IDs. Total, página, filas y metadatos pertenecen a la misma instantánea de la RPC `STABLE`; no son dos solicitudes separadas de count/lista.
- `consultar_historial_detalle(uuid)`: un registro y únicamente sus eventos de creación, seguimientos y finalización mediante las vistas existentes. Orden agregado `fecha_hora, evento, id`, sin parsear/reordenar timestamps en JavaScript. Preserva `estado_historico` y `estado_actual`.
- Ausente y oculto por RLS devuelven el mismo resultado SQL `record=null, events=[]`, convertido por la API al mismo 403 anterior. Perfil no activo: rechazo. La autenticación de la API, validación de zona/rol, parámetros y contratos JSON de la interfaz se conservan.

`lib/cuaderno/history.ts` elimina `allRows`, búsqueda/conteo/paginación locales y lecturas HTTP separadas de catálogos. Comprueba forma del resultado, tamaño 20, total y página coherentes. Una migración ausente o resultado incompatible genera error sanitizado; no hay fallback masivo que oculte un despliegue incompleto.

## 2. Búsqueda y metadatos

La API mantiene `trim()` y límite de 200 unidades UTF-16. SQL valida ese mismo límite, también con caracteres suplementarios. Normaliza con NFD y elimina el mismo bloque de marcas U+0300–U+036F; `strpos` busca literalmente ubicación + salto de línea + descripción. `%`, `_` y barras no son comodines. La búsqueda ocurre antes de contar/paginar, sin búsqueda por palabras ni extensión nueva.

**Diferencia documentada:** JavaScript usaba `toLocaleLowerCase("es")`; PostgreSQL usa `lower` con la collation de la base. Los casos españoles habituales, incluidas tildes, diéresis y ñ descompuestas, mantienen la intención anterior. No se afirma equivalencia Unicode universal: por ejemplo, sigma griega contextual puede diferir. La versión Unicode/collation del servidor también puede variar. Revisar los casos relevantes en la base real. La RPC recibe el texto tal como se pasa; el recorte Unicode del comportamiento web sigue a cargo de la API, no de un `btrim` SQL distinto.

Las etiquetas se resuelven con `LEFT JOIN` a perfiles bajo RLS y fallback explícito, sin ocultar una ocurrencia por un perfil no visible. La lista incluye opciones completas de tipos de categoría actual y operadores visibles para técnico/supervisor, independientemente de página/filtros. Conserva referencias inactivas históricas. Operador recibe opciones de operadores vacías, como antes. Zonas reutilizadas del contexto autenticado. El detalle no descarga catálogos de filtros. No hay caché global privada.

## 3. Migración y archivos

| Archivo | Cambio |
|---|---|
| `supabase/migrations/20261203120000_optimizar_consultas.sql` | Nueva migración transaccional: helper de normalización y dos RPC; notificación de recarga de esquema |
| `lib/cuaderno/history.ts` | Integración optimizada manteniendo validaciones y respuesta pública |
| `supabase/manual/comprobar_optimizacion_consultas.sql` | Consultas manuales de resultados, permisos, orden, búsqueda y vacíos; **no ejecutadas** |
| `supabase/manual/revertir_optimizacion_consultas.sql` | Retirada opcional de las tres funciones nuevas, tras volver al código anterior |
| `docs/api-cuaderno.md` y este reporte | Contrato, despliegue, comparación y límites |

La ruta `app/api/cuaderno/consulta/route.ts` no necesita cambios: ya delega en el helper. No cambian tipos públicos ni componentes. `docs/diagnostico-rendimiento.md`, previamente sin seguimiento, se preserva como línea base. Seguimiento en `odd/tasks/optimizacion-consultas.md`, fuera del commit.

Las funciones son `SECURITY INVOKER`, con `search_path=''`, privilegios revocados de PUBLIC/anon y EXECUTE solo a `authenticated`. Las RPC comprueban rol activo y las vistas/tablas conservan RLS. No se usa `service_role`, SQL dinámico ni escrituras de datos. Se mantienen las funciones/vistas anteriores.

**Índices:** revisados los existentes de ocurrencias (PK, zona/estado/fecha, tipo, creador y categoría/fecha/zona), anotaciones `(ocurrencia_id,fecha_hora,id)` y asignaciones/sesiones. Se reutilizan, sin crear índices especulativos o duplicados; el uso real del plan sigue sin medir. No se modifica ninguna migración anterior ni política RLS.

## 4. Comparación teórica: peticiones y filas

Cuenta de peticiones **Next.js → Supabase**, sin login/renovación de Auth, reintentos o abortos. La autenticación por endpoint sigue siendo tres solicitudes secuenciales. `C(X)` incluye lotes no vacíos más el vacío final; con límite efectivo c, `C(X)=ceil(X/c)+1`, incluso un conjunto vacío requiere una consulta. N: coincidencias SQL anteriores a la búsqueda; A: registros visibles; E: eventos de zona; K: eventos del registro seleccionado.

| Operación | Antes | Después propuesto por el código |
|---|---|---|
| Lista/página | `5 + C(N)` peticiones; N ocurrencias transferidas | 4 peticiones: 3 auth + 1 RPC; máximo 20 ocurrencias |
| Detalle autorizado | `5 + C(A) + C(E)` peticiones; A ocurrencias + E eventos | 4 peticiones; 1 ocurrencia + K eventos |
| Cuenta | Técnico/supervisor 3; operador 7–8 | Sin cambios |
| Dashboard | 4–6 | Sin cambios |

Ejemplo condicionado a N=386 y c=500: lista de 7 a 4 peticiones y de 386 a hasta 20 ocurrencias Supabase→Next. Detalle de 9 a 4 si A y E cabían en un lote no vacío cada uno. Los catálogos continúan viajando como opciones completas autorizadas, ahora dentro de la RPC; el conteo SQL no equivale a transferir filas. No se promete una reducción equivalente de bytes ni de duración.

Primera entrada al historial, con cuenta todavía sin cargar: de 10 a 7 peticiones para lector global; de 14–15 a 11–12 para operador, bajo ese mismo ejemplo. La cuenta se mantiene y puede seguir siendo una parte significativa de la espera. Si la UI corrige una página y vuelve a consultarla, puede haber otra petición como antes: no se modifica ese componente.

**Mediciones aportadas por el usuario:** Auth 269 ms, Cuenta 1,76 s, Historial 1,55 s. Son preliminares, no reproducidas aquí y no identifican por sí solas la causa. **No existe medición posterior.** Las reducciones anteriores se deducen de rutas de código, no de una ejecución real. Para comparar después, repetir mismos rol/filtros/datos/entorno y separar primer acceso de navegación posterior según el [diagnóstico](diagnostico-rendimiento.md#7-medición-futura-antes-y-después).

## 5. Aplicación por el usuario

1. Revisar el diff y conservar una copia del helper anterior de `4da843c`. Confirmar que las migraciones inicial y funcional ya están aplicadas. No volver a ejecutarlas.
2. Revisar `20261203120000_optimizar_consultas.sql` y aplicarla **una sola vez, completa**, en el proyecto de demostración correcto mediante el procedimiento habitual. Requiere PostgreSQL 15+ existente y encoding UTF8. Incluye BEGIN/COMMIT, sin datos nuevos ni cambios de RLS; un error debe impedir aplicación parcial.
3. Antes de usar la interfaz, ejecutar por bloques las comprobaciones manuales del apartado siguiente. La migración notifica `pgrst` para actualizar la caché del esquema; si las RPC no aparecen, comprobar esa recarga, firmas y permisos, sin ampliar privilegios.
4. Solo después usar el código optimizado y compilar/probar desde la computadora del usuario. El código anterior también funciona con las nuevas funciones presentes, lo que permite aplicar SQL antes de desplegar la API nueva.

Si el código optimizado se utiliza sin migración, lista y detalle fallarán con 503; no es una prueba de pérdida de datos. No se implementa selección automática de versión ni cambios de configuración.

## 6. SQL de comprobación y prueba manual

Abrir [`supabase/manual/comprobar_optimizacion_consultas.sql`](../supabase/manual/comprobar_optimizacion_consultas.sql). **No ejecutarlo entero sin sustituir placeholders**. Leer cada bloque, reemplazar IDs por cuentas/registros existentes de demo y ejecutar solo el bloque correspondiente. No editar usuarios/perfiles ni insertar datos para estas comprobaciones.

- A: inspeccionar `prosecdef=false`, `provolatile=s`, anon sin EXECUTE y authenticated con EXECUTE.
- B: transacción con `SET LOCAL ROLE authenticated` y claims del usuario de demo; comparar total visible, 20 filas, última página, IDs descendentes, normalización y subcadenas `%`/`_`, categorías/estado y vacío. Repetir con operador/técnico/supervisor y combinaciones reales de fechas/zona/tipo/operador que ya se utilicen. No medir como propietario: cambiar solo claims sin SET ROLE no reproduce RLS.
- C: contrastar detalle y diario filtrado por registro; verificar creación, seguimientos, finalización y estados. Con operador, un ID ajeno y uno ausente producen el mismo null/[]; una zona ajena por RPC no entrega registros. La API, además, rechaza zona ajena con 403.
- D: entradas largas/página inválida deben fallar con 22023. Probar límite 200, caracteres suplementarios y, si existe perfil inactivo de demo, rechazo 42501. Anon no puede ejecutar. No se crearon ni modificaron perfiles para probar.

Las transacciones manuales terminan en ROLLBACK. Si una entrada inválida aborta la transacción, hacer ROLLBACK antes de la siguiente. Los bloques con error se ejecutan por separado. SQL Editor con rol/claims simula autorización de base, **no reemplaza probar un JWT real en la API**.

Checklist de interfaz pendiente:

- [ ] Entrar con cada rol; historial, pendientes y opciones autorizadas sin cambios visuales.
- [ ] Página 1/2/última, total exacto, rango fuera de límite, cero resultados y empates de fecha; máximo 20 filas, sin duplicados por orden inestable.
- [ ] Combinar todos los filtros; buscar ubicación/descripción, mayúsculas, tildes, ñ, `%`, `_`, texto vacío y límite 200. Limpiar/aplicar/actualizar como antes.
- [ ] Abrir detalles pendientes/finalizados: original, creación y seguimientos completos, nombres históricos y diferencia entre estado del evento y actual.
- [ ] Tras alta, seguimiento, finalización o cierre ya autorizados en la demo, comprobar invalidación de lista y detalle sin alterar esas operaciones. Probar reducción de la última página de pendientes.
- [ ] Operador no accede a otra zona por parámetros o ID; sesión ausente/perfil inactivo rechaza. Dashboard sigue funcionando con sus RPC anteriores.
- [ ] Compilar y comparar tiempos/Network con la línea base, distinguiendo lista aislada de cuenta + lista. No registrar ni compartir tokens.

## 7. Reversión

La reversión más sencilla es **restaurar únicamente `lib/cuaderno/history.ts` de la base anterior `4da843c`**, después de revisar/conservar cambios locales. No hacer reset del repositorio ni revertir archivos de otros módulos. Volver a compilar/desplegar ese código por el procedimiento habitual. Las RPC antiguas siguen disponibles y no hay transformación de datos que deshacer.

Se pueden dejar las funciones nuevas instaladas: el código anterior no las utiliza. Si se desea retirarlas, confirmar antes que ninguna instancia siga utilizando el helper optimizado y revisar/ejecutar [`supabase/manual/revertir_optimizacion_consultas.sql`](../supabase/manual/revertir_optimizacion_consultas.sql). Solo elimina las dos RPC nuevas y su helper, sin CASCADE, índices, tablas, RLS ni datos. La retirada no debe preceder a la restauración del código.

Si se registró la migración con herramientas de despliegue, gestionar esa retirada como una migración compensatoria nueva conforme al historial del proyecto, no modificar una migración aplicada ni editar automáticamente su registro. Para volver a avanzar después de retirar funciones, crear una nueva migración aditiva; no asumir que el mismo archivo ya registrado volverá a ejecutarse.

## 8. Validación, límites y riesgos

| Comprobación | Estado |
|---|---|
| `npm run lint` | Aprobado |
| `npm run typecheck` | Aprobado |
| `git diff --check` | Aprobado |
| Revisión independiente SQL/API | Sin bloqueadores identificados en S1–S8; exclusivamente estática, no ejecución SQL |
| Aplicación/ejecución SQL, RLS real, compilación e interfaz | No realizadas; pendientes del usuario |

No se ejecutaron tests, build, navegador/CUA, servidores, operaciones remotas, carga/concurrencia ni se instalaron dependencias. Pruebas existentes intactas. Sin commit ni push; `odd/` fuera de seguimiento. Engram estaba indisponible; seguimiento local sin recuperación.

El conteo/búsqueda aún puede recorrer filas dentro de PostgreSQL; OFFSET profundo y catálogo completo no son de coste constante. El detalle devuelve todos los eventos del ID, que podrían crecer; no toda la zona. La RPC JSON evita el límite de filas de PostgREST sobre conjuntos SETOF, pero no elimina límites de tamaño/tiempo del servicio. No se han visto planes reales ni probado sintaxis/normalización/permisos en PostgreSQL. Mantener validaciones estáticas no acredita rendimiento ni compatibilidad en ejecución. La autenticación y cuenta no se optimizan en esta tarea.

Risk: items 1, 2 y 4 (migración aditiva, privilegios/RLS y snapshot de conteo/página). Referencias de semántica: [normalización de cadenas PostgreSQL 15](https://www.postgresql.org/docs/15/functions-string.html), [snapshots de funciones STABLE](https://www.postgresql.org/docs/15/xfunc-volatility.html). No se declara aprobada ninguna prueba SQL no ejecutada.

# Diagnóstico de rendimiento — 008.1

**Recomendación:** optimizar primero la consulta de historial y el detalle, trasladando búsqueda, conteo y paginación efectiva a PostgreSQL. El dashboard ya utiliza un agregado SQL; no necesita una reescritura general.

Diagnóstico estático del código local, base `4da843c`, 3 de diciembre de 2026. Los aproximadamente 386 registros son contexto informado por el usuario, no un conteo verificado. **No hay mediciones reales ni optimizaciones implementadas.** Solo se crea este documento; no se modifican aplicación, migraciones, RLS, datos o dependencias.

## 1. Funcionamiento actual comprobado

### Historial y pendientes

1. El navegador realiza un GET a `/api/cuaderno/consulta`. El servidor autentica con tres peticiones consecutivas a Supabase: `getUser`, perfil activo y zonas visibles.
2. `queryHistory` valida los parámetros. Fecha, zona, categoría, tipo, estado y operador se envían a `consultar_registros`; Pendientes fuerza el estado pendiente. **Estos filtros ya se aplican en SQL**, no únicamente en Next.js.
3. `allRows` solicita lotes de hasta 500 registros hasta recibir un lote vacío. Incluso si el primer lote tiene solo 386 filas, realiza otra petición para comprobar el final. Esto contempla que el límite de la API pueda ser menor que 500.
4. En paralelo con esa recuperación, se consultan tipos y perfiles completos visibles para obtener nombres y opciones de filtro.
5. Next.js aplica `q` sobre ubicación y descripción, normaliza acentos/mayúsculas, invierte el orden SQL, calcula el total, ajusta la página y devuelve solo 20 registros.

**Consecuencia:** la interfaz pagina a 20, pero cada página vuelve a descargar en el servidor todas las coincidencias de los filtros SQL. La búsqueda textual no reduce lo descargado desde PostgreSQL. No se envía todo ese historial al navegador: el exceso está principalmente entre Supabase y Next.js.

Evidencia: `lib/cuaderno/auth.ts:22–33`; `lib/cuaderno/history.ts:15–47,68–98`; `app/api/cuaderno/consulta/route.ts`.

### Detalle de una ocurrencia

Recupera todos los registros visibles, busca el ID en Next.js, consulta catálogos y luego recupera todos los eventos de la zona para quedarse con los del registro. Son fases sucesivas, aunque los dos catálogos se consultan en paralelo entre sí. Se transfieren registros y eventos ajenos al detalle solicitado. Ausencia y falta de autorización producen la misma respuesta.

Evidencia: `lib/cuaderno/history.ts:56–66`. Este es otro objetivo prioritario, independiente del tamaño de la tabla que muestra el historial.

### Reportes

`/api/cuaderno/reportes` repite la autenticación de tres peticiones y ejecuta una sola llamada a `resumen_registros`. Después resuelve únicamente tipos y perfiles referenciados en un máximo de dos lotes paralelos; las zonas se reutilizan del contexto autenticado. No descarga ocurrencias para calcular estadísticas. Todas las tarjetas y gráficos comparten el mismo resumen filtrado.

Evidencia: `lib/cuaderno/reports.ts:49–93`; `app/api/cuaderno/reportes/route.ts`.

### Cuenta, sesión y actualizaciones

- Al entrar con sesión persistida, `/api/cuenta` se completa antes de mostrar los módulos. Técnico/supervisor solo necesitan la autenticación base. Operador además consulta turnos; luego asignación, última sesión y `consultar_turno` en paralelo; puede necesitar recuperar la asignación histórica de esa sesión.
- `consultar_turno` devuelve registros de la sesión, pendientes de zona y registros con anotaciones de esa sesión; no es una consulta de perfil mínima. Sus datos sí sirven al flujo operativo actual.
- No se encontró sondeo periódico del historial. Escribir filtros no consulta hasta aplicar. Cambiar página/pestaña, actualizar, rotar token o invalidar datos sí puede consultar.
- Actualizar el cuaderno refresca cuenta y lista. Una operación invalida datos y reconcilia cuenta; si hay detalle abierto, también se vuelve a consultar. Es una decisión de consistencia, no prueba de un fallo.
- El ajuste de una página que queda fuera de rango actualiza `page` y puede provocar una segunda consulta completa con la página corregida.
- Los temporizadores de acceso operativo actualizan la presentación local; no significan consultas por segundo. Hay protección contra respuestas obsoletas y abortos en cliente. `allRows` comprueba aborto entre lotes, pero no pasa la señal a `ctx.rpc`: no acredita cancelar una consulta SQL ya iniciada.

Evidencia: `lib/auth/account.ts:11–51`; `components/layout/workspace.tsx:23–38`; `components/auth/session-provider.tsx:45–84,101,128–157`; `components/cuaderno/notebook-screen.tsx:18–48`; `components/cuaderno/record-detail.tsx:19–30`; `components/auth/operational-access.ts:5–15`; migración funcional:412–420.

## 2. Peticiones estimadas por operación

Se cuentan **peticiones HTTP de Next.js a Supabase**, no sentencias SQL, archivos estáticos ni renders. Una petición del navegador puede generar varias peticiones al proveedor.

Definiciones: `C(N)` es el número de lotes RPC para N filas, incluido el lote vacío final. Con un límite efectivo constante `c ≤ 500`, `C(N) = ceil(N/c) + 1`, y `C(0) = 1`. `N` son coincidencias SQL antes de `q`; `A`, todos los registros visibles; `E`, eventos visibles de la zona. `f` vale 0 o 1 según se necesite asignación histórica. `t` y `p` valen 0 o 1 si hay tipos o perfiles que resolver.

| Operación, con sesión ya disponible | Peticiones a Supabase | Ejemplo condicionado |
|---|---:|---|
| Lista/página de historial o pendientes | `5 + C(N)` | 7 si N=386 y c=500, aunque se muestren 20 |
| Detalle autorizado | `5 + C(A) + C(E)` | 9 si ambos conjuntos tienen entre 1 y 500 filas y c=500 |
| Reporte | `4 + t + p` | Entre 4 y 6 |
| Cuenta de técnico/supervisor | 3 | Auth, perfil y zonas |
| Cuenta de operador | `7 + f` | Entre 7 y 8 |

La lista suma tres peticiones de autenticación, dos catálogos y sus lotes. El detalle suma otros lotes para eventos. Estas cantidades no incluyen reintentos de transporte, renovación/login de Auth, errores que cortan el flujo ni solicitudes abortadas.

**Primera entrada o recarga completa:** cuenta y módulo forman dos GET del navegador y sus trabajos se encadenan. Con N=386 y c=500, historial implica unas 10 peticiones para técnico/supervisor o 14–15 para operador. Entrar al dashboard implica 7–9 o 11–14, respectivamente. Navegar con la cuenta ya cargada no implica necesariamente volver a cargarla.

**Actualizar el cuaderno:** vuelve a pedir cuenta y lista; los cambios síncronos de revisiones normalmente se agrupan, por lo que no debe afirmarse que tres cambios de estado generan tres GET de lista. Con detalle abierto puede sumarse su consulta. No se midió cuántas solicitudes adicionales pueden aparecer en desarrollo por remontajes o efectos.

## 3. Cuellos de botella: hechos frente a hipótesis

| Punto | Comprobado en código | Lo que requiere medición |
|---|---|---|
| Lectura completa por página | Recuperación de N filas y búsqueda/conteo/página en Next.js | Qué proporción del tiempo y bytes explica con 386 filas |
| Detalle amplio | Descarga A registros y E eventos para un solo ID | Coste real por zona y acumulación de eventos |
| Latencia acumulada | Auth de tres etapas y bucles de lotes secuenciales | RTT navegador→Next y Next→Supabase, región, conexión fría y transferencia |
| Catálogos repetidos | Dos consultas completas de tipos/perfiles por lista o detalle | Si son una parte importante del tiempo o un coste pequeño |
| Contexto operativo | Cuenta agrega consultas necesarias para programación/sesión/pendientes | Si retrasa principalmente la primera entrada frente a cambiar página |
| Planes SQL/RLS | Vistas con joins, UNION ALL, filtros comunes y políticas | Coste por política, ordenación, lecturas y uso real de índices |
| Actualizaciones React | Hay revisiones y relojes locales; no son todos disparadores de red | Coste de render y solicitudes duplicadas reales en el entorno observado |

**No se puede atribuir la demora a «demasiados registros» ni a falta de índices sin medir.** Con este volumen, varios viajes de red o la compilación de desarrollo pueden pesar más que recorrer unas centenas de filas. Esa es una hipótesis razonable, no una causa demostrada.

El camino crítico no es la suma de todas las peticiones: en lista es Auth×3 seguido del mayor coste entre lotes secuenciales y catálogos paralelos; en detalle, Auth×3 → registros → catálogos → eventos. En cuenta de operador: Auth×3 → turnos → tres consultas paralelas → asignación histórica opcional.

## 4. SQL, índices y RLS revisados

Las referencias siguientes corresponden a archivos versionados, **no a un inventario del PostgreSQL remoto**. No se verificó que el despliegue tenga idénticos objetos o estadísticas.

- `reporte_registros` une ocurrencias, asignaciones, tipos y sesión opcional. `cuaderno_eventos` combina cinco ramas con `UNION ALL`. Ambas son vistas `security_invoker`, no vistas materializadas (`20261203090000_modelo_funcional.sql:376–410`).
- `consultar_registros` y `consultar_cuaderno` ya admiten `LIMIT/OFFSET`, hasta 500, y orden estable ascendente. El problema es que el consumidor recorre todos los lotes antes de devolver la página (`:442–452`).
- `cumple_filtros` aplica fechas inclusivas Lima y predicados opcionales mediante JSON (`:424–439`). Que el optimizador pueda incorporar esos predicados, usar índices y empujar filtros a las vistas depende del plan; no se comprobó con EXPLAIN.
- `resumen_registros` materializa una base filtrada en un CTE y la reutiliza para totales y siete agrupaciones (`:454–471`). No equivale a crear una vista materializada persistente; su coste de memoria/temporales a mayor volumen está sin medir.
- Las políticas usan `puede_leer_zona`, con comprobaciones de rol, asignación vigente o última sesión con ingreso (`:191–201,357–372`). Ser `STABLE` no prueba que un helper dependiente de cada zona se ejecute una sola vez. No desactivar ni eludir RLS para acelerar.

Índices explícitos relevantes ya declarados:

| Área | Índices existentes |
|---|---|
| Ocurrencias | `(zona_id, estado, fecha_creacion DESC)`, tipo, creador, asignación/zona/creador; adicional `(categoria, fecha_creacion, zona_id)` |
| Anotaciones | `(ocurrencia_id, fecha_hora, id)`, asignación/zona/usuario y usuario |
| Asignaciones | `(operador_id, inicio, fin)`, zona y turno |
| Sesiones | `(zona_id, ingreso DESC)` y unicidad parcial de sesión abierta por operador/zona |

Fuentes: migración inicial `20261201090000_cuaderno_ocurrencias.sql:118–131`; funcional `:99–101,135`. También existen índices derivados de claves primarias/únicas. **No crear duplicados sin revisar los existentes.**

Un índice de orden `(fecha_creacion, id)` o uno adecuado al caso zona/estado podría beneficiar la página descendente; no hay uno global explícito con esa combinación. `(operador_id, ingreso DESC, id DESC)` en sesiones es otro candidato si la última sesión resulta costosa. El índice zona/estado/fecha existente no garantiza resolver igual de bien una consulta sin estado. Son candidatos para contrastar con planes, no cambios aprobados.

`security_invoker` conserva permisos/RLS, pero no garantiza uso de índices ni empuje de predicados. Las condiciones de seguridad y funciones no leakproof pueden limitar planes. Añadir `security_barrier` no es una solución genérica de rendimiento.

## 5. Propuesta sencilla, beneficios y riesgos

| Prioridad | Propuesta futura | Beneficio esperado | Complejidad / riesgo |
|---|---|---|---|
| 1 | Una RPC de lista que aplique todos los filtros, `q`, conteo exacto, ajuste de página y devuelva máximo 20 filas | Transferencia acotada, evita el lote vacío y releer todas las filas en Next; conserva número de páginas | Media: preservar semántica, RLS, orden y consistencia entre total/página |
| 2 | Detalle por ID y eventos por registro, no por toda la zona | Evita descargar datos ajenos; coste proporcional al detalle | Baja/media: mismo tratamiento de ausente/no autorizado y cronología de eventos |
| 3 | Resolver etiquetas de filas en SQL o por IDs; separar/reutilizar opciones de catálogo con alcance autenticado | Menos consultas/repetición; sin descargar todos los perfiles por cada página | Media: RLS de nombres, catálogo histórico y opciones no limitadas a la página |
| 4 | Evaluar planes y añadir solo índices justificados | Menor coste de filtrado/ordenación al crecer | Baja/media: mantenimiento y espacio; un índice innecesario no elimina la latencia de red |
| 5 | Reducir viajes de cuenta/autenticación si siguen dominando; evitar refrescar cuenta por una lectura sin necesidad operativa | Mejora de primera entrada/refresh cuando ese tramo es significativo | Media/alta: no omitir perfil activo, zonas vigentes ni reconciliación tras mutaciones |

### Contrato que debe conservar la futura paginación

- Mantener API/interfaz y respuesta `records`, `total`, `page`, `pageSize=20`, `catalogs`, filtros actuales y restricciones por rol. Nueva RPC aditiva y migración nueva si se autorizan después; nunca editar una migración ya aplicada.
- Orden final `fecha_creacion DESC, id DESC`, equivalente a invertir el orden SQL ascendente actual. Conservar precisión de PostgreSQL, sin reordenar timestamps desde JavaScript.
- Aplicar búsqueda **antes** del conteo y del límite; contar solo filas visibles por RLS. Una sola instantánea SQL para total, página corregida y filas evita inconsistencias entre dos lecturas separadas. Sin resultados: total 0, página 1, arreglo vacío. No usar solo `count(*) OVER()` si se pierde el total cuando la página solicitada queda vacía.
- La búsqueda actual es una subcadena literal, sin distinguir mayúsculas ni ciertos acentos, sobre `ubicacion + salto de línea + descripcion`, con texto recortado y máximo 200 caracteres. `ILIKE` por sí solo no conserva acentos; `%` y `_` no deben convertirse accidentalmente en comodines. La normalización PostgreSQL debe contrastarse con la NFD actual antes de cambiarla.
- Búsqueda de texto completo por palabras (`tsvector`) no es equivalente a buscar subcadenas; no sustituirla sin una decisión funcional. Para 386 filas, empezar por búsqueda literal SQL. Trigramas/normalización indexada solo si el crecimiento y planes lo justifican; requieren evaluar extensión y coincidencia exacta de la expresión, no añadir dependencias por anticipado ni declarar funciones falsamente inmutables.
- Preservar semántica de estado actual e histórico, nombres originales/inactivos autorizados y precisión del diario. En detalle, no filtrar solo una rama del UNION: incluir creación, seguimientos y finalización del registro.

### Límites de caché y paralelismo

Mantener validación de identidad/perfil por petición y `no-store` para datos privados. No compartir globalmente catálogos, perfiles, permisos ni respuestas entre usuarios. Una reutilización futura puede limitarse a la sesión/identidad, con vigencia corta e invalidación por cambio de usuario, rol o autorización; no usarla para decidir permisos en lugar de RLS.

Los catálogos ya están en paralelo; añadir `Promise.all` indiscriminadamente no elimina los tres pasos de autenticación. Si la RPC incluye nombres, conservar fallback cuando RLS no permita leer un perfil, sin ocultar por un JOIN interno una ocurrencia que sí es visible. Las opciones de filtros deben seguir cubriendo el ámbito autorizado, no solo los 20 resultados actuales.

Con 386 coincidencias y límite 500, mover solo la lista a una RPC paginada reduce los viajes de 7 a 6 si se mantienen ambos catálogos: **la ganancia principal es transferir hasta 20 ocurrencias en vez de 386**, no prometer que toda la pantalla será 19 veces más rápida. Resolver metadatos/reducir viajes puede aportar más si la red domina. El conteo exacto todavía procesa coincidencias en PostgreSQL; no promete trabajo constante.

OFFSET con orden estable es suficiente para este prototipo. Paginación por cursor, Redis, réplicas, vistas materializadas persistentes o un motor externo de búsqueda no se justifican ahora y complicarían compatibilidad o actualización de datos. El dashboard se conserva salvo evidencia posterior de un problema específico.

## 6. Desarrollo frente a producción

`package.json` usa `next dev`, `next build` y `next start`. No se ejecutó ninguno. La compilación inicial y trabajo adicional de desarrollo pueden explicar parte de la demora de la primera solicitud, pero no se conoce el modo donde el usuario la observó. No confundir arranque frío con navegación posterior ni inferir producción desde desarrollo.

Las peticiones privadas usan `cache: "no-store"` (`components/auth/session-provider.tsx:13`). Una caché compartida no es la respuesta automática. Comparar el mismo caso, datos, rol, red y alojamiento en modos equivalentes; registrar región de Next y Supabase si se dispone de esa información, sin asumir que estén alejadas.

## 7. Medición futura antes y después

**Plan para una tarea autorizada posterior; no realizado aquí.** No requiere pruebas de carga ni concurrencia.

1. Elegir casos reproducibles: entrada completa, página 1 y 2, búsqueda con/sin coincidencias, pendientes, detalle y reporte. Usar un operador y un lector global, sin compartir credenciales. Mantener iguales filtros, datos y entorno entre versiones.
2. El usuario puede medir en Network de su navegador, cuando decida ejecutar la aplicación: número de GET a la API, duración, TTFB y bytes de respuesta. Separar primera solicitud de posteriores; hacer cinco repeticiones secuenciales manuales y comparar mediana/rango, no solo la más rápida. No mezclar cuenta+lista con una lista ya montada.
3. Network solo muestra navegador→Next. Para explicar Next→Supabase, proponer instrumentación temporal posterior con un ID de correlación y tiempos de cada etapa: auth, lotes, catálogos, cuenta y serialización. Registrar número de lotes/filas/bytes; nunca tokens, contenido personal ni credenciales. Esta instrumentación no se añadió.
4. Si SQL domina, solicitar autorización específica para inspeccionar planes en un entorno de demo controlado, con el rol/RLS y parámetros representativos, usando `EXPLAIN (ANALYZE, BUFFERS)`. Este comando ejecuta la consulta; no ejecutarlo ahora ni medir solo como propietario/service role, que no reproduce las políticas del usuario.
5. Contrastar resultados: mismos IDs, orden, total, página corregida, nombres y filtros; mismos rechazos por rol; página de 20 y búsqueda con acentos, `%`, `_`, cero coincidencias y empate de fechas. Son comprobaciones futuras, no pruebas declaradas aprobadas.

Plantilla mínima para registrar evidencia:

| Caso / rol / filtros / modo | Frío o repetido | GET navegador | Peticiones Supabase | Filas Supabase→Next | Bytes API | Tiempo total / TTFB | Mediana / rango |
|---|---|---:|---:|---:|---:|---|---|
| Antes | Pendiente | — | — | — | — | — | — |
| Después | Pendiente | — | — | — | — | — | — |

Beneficio confirmado solo cuando disminuyen tiempos/transferencias medidas **sin cambiar resultados ni permisos**. No se establece una promesa de milisegundos sin línea base.

## 8. Alcance y siguiente paso

Se revisaron código, SQL/RLS e índices versionados con lecturas estáticas. No se usaron navegador, servidores, build, tests, dependencias nuevas, operaciones remotas ni carga/concurrencia. No hubo commit ni push. `odd/` permanece sin seguimiento; no se crearon tareas de implementación ni se intentó recuperar la conexión de Engram.

**Siguiente paso recomendado:** medir la línea base y, con autorización independiente, implementar primero lista SQL paginada/buscable con conteo coherente y detalle por ID. Después reducir metadatos/viajes y evaluar índices según evidencia. Este diagnóstico no autoriza ni implementa esas optimizaciones.

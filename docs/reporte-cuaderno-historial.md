# Cuaderno digital, historial y filtros — 005

> Antecedente de su etapa. El registro, seguimiento y cierre implementados posteriormente se documentan en [el reporte 006](reporte-flujo-operativo.md); los resultados originales de validación se conservan aquí.

**Implementado en archivos locales; validación visual y funcional pendiente del usuario.** No se modificaron migraciones, RLS, reglas de inicio, datos históricos ni dependencias. Sin commit/push; `odd/` permanece fuera del commit. Los conteos y la compilación de la etapa anterior fueron informados por el usuario, no revalidados aquí.

## Funcionalidades

- `/cuaderno`: tabla cronológica de ocurrencias originales, más recientes primero, con fecha/hora Lima, zona, categoría, tipo, ubicación, descripción, responsable, severidad y estado. Nombres legibles, sin UUID visibles; 20 registros por página y total de coincidencias.
- Filtros globales por fechas inclusivas, zona permitida, categoría, tipo, estado y operador (solo técnico/supervisor); búsqueda literal por ubicación/descripción, ignorando mayúsculas y tildes. Aplicar/limpiar, carga, vacío, error y reintento.
- Historial/Pendientes reutilizan tabla y filtros. Operadores conservan inicio/estado en el resumen compacto y consultan pendientes heredados de la zona autorizada, sin exigir una nueva sesión para leer. Técnico/supervisor consultan todas las zonas sin acciones operativas.
- Detalle en modal de solo lectura: información original, motivo, creación/autor, zona/tipo/categoría/ubicación, estado/severidad, finalizador/fecha y cronología de registro inicial, seguimientos y finalización. Estado histórico separado del actual. Cierre por botón o Escape; sin edición, anotaciones nuevas ni finalización.

## API y decisión proporcional

Nuevo `GET /api/cuaderno/consulta`, con la autenticación existente y el JWT del usuario. Reutiliza `consultar_registros` para ocurrencias y `consultar_cuaderno` para eventos; catálogos/perfiles conservan RLS. El servidor valida filtros de rol/zona, y no distingue entre detalle inexistente y no autorizado. API anterior intacta.

Los RPC actuales no ofrecen búsqueda textual, total ni orden descendente configurable. Para este prototipo, el servidor lee sus páginas autorizadas hasta una página vacía, busca/ordena/cuenta y después devuelve la página de 20 filas. Así no se busca solo en los registros visibles ni se cuentan anotaciones como nuevas ocurrencias. No se construye SQL con el texto buscado. **Coste:** cada consulta puede leer todo el conjunto filtrado; adecuado como solución sencilla para el volumen académico, no diseñado para grandes volúmenes. Las lecturas por páginas no constituyen un snapshot transaccional único.

## Archivos

Creados: `app/api/cuaderno/consulta/route.ts`, `lib/cuaderno/history.ts`, `lib/cuaderno/history-types.ts`, `components/cuaderno/record-detail.tsx` y este reporte.

Modificados: `components/cuaderno/notebook-screen.tsx`, `app/globals.css` (estilos aislados de historial/modal), `docs/api-cuaderno.md`, `docs/modelo-funcional.md` y `README.md`. Seguimiento local: `odd/tasks/cuaderno-historial.md`.

Se conservaron autenticación, inicio de turno, API previa, migraciones y pruebas automatizadas. No se añadieron dependencias ni pruebas nuevas.

## Validaciones ejecutadas

| Comprobación | Resultado |
|---|---|
| `npm run lint` | PASS final, exit 0 |
| `npm run typecheck` | PASS final, exit 0 |
| `git diff --check` | PASS final, exit 0 |
| Pruebas automatizadas | Conservadas, **no ejecutadas** por alcance de validación solicitado |
| Build | **No ejecutado:** se respeta la prohibición explícita de la sección 8, aunque una lista posterior repita el comando. El usuario compilará localmente |
| Navegador, servidor, capturas y prueba manual | **No ejecutados**, por instrucción expresa |
| Revisión independiente | Realizada; corrección de orden temporal revalidada estáticamente. Sin pruebas adicionales |

La revisión estática detectó un defecto de precisión: reordenar timestamps con `Date.parse` podía invertir eventos separados por microsegundos. Se corrigió conservando el orden cronológico exacto del RPC y revirtiendo sus filas para el historial descendente; el verificador confirmó la corrección en código. No se afirma reproducción ni prueba funcional de esa corrección.

## Comprobación manual breve

1. Operador: comprobar resumen compacto, inicio y recuperación de sesión existentes; consultar Historial/Pendientes con la zona permitida y pendientes de turnos anteriores. Sin asignación, no debe habilitarse el inicio.
2. Técnico/supervisor: historial directo, todas las zonas, filtro de operador y ninguna acción operativa. Comprobar nombres legibles y ausencia de UUID en tabla/detalle.
3. Aplicar rango de fechas Lima, categoría, tipo, estado y zona; buscar un texto que no esté en la primera página. Confirmar total y resultados sobre todo el conjunto; probar cero coincidencias y **Limpiar filtros**.
4. Recorrer páginas: 20 filas, orden más reciente primero y total consistente; una anotación no debe sumar otra ocurrencia. Cambiar a Pendientes debe forzar ese estado sin duplicar tabla.
5. Abrir un registro seguido/finalizado: revisar descripción/motivo originales, autor de cada acción, orden cronológico, estados histórico/actual y finalización. Cerrar con botón/Escape; verificar foco y tabla horizontal en móvil.
6. Cambiar filtros rápidamente y después cerrar sesión: no deben aparecer datos de consultas o usuarios anteriores. Probar error de conexión y reintento; compilar localmente cuando corresponda. Estas comprobaciones **no se realizaron en esta tarea**.

## Límites

Consulta exclusivamente de lectura. No se implementaron dashboard, alta, edición, seguimiento, finalización ni cierre completo. La integración real con Supabase y la presentación en el navegador quedan pendientes del usuario; las validaciones técnicas no las acreditan. Engram no resolvió identidad canónica: seguimiento local y espejo pendiente.

Risk: items 2 y 4 (alcance de lectura por rol/RLS y respuestas asíncronas). No se cambió el modo RDD desactivado.

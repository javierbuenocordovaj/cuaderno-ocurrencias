# Dashboard y reportes operativos — 007

**Implementación local; compilación, integración y presentación pendientes de validación del usuario.** No se ejecutaron servidores, navegador, pruebas automatizadas ni operaciones contra Supabase. Sin commit ni push.

## 1. Funcionalidades implementadas

`/reportes` sustituye el placeholder por un dashboard adaptable a portátil/móvil, conservando navegación, encabezado y colores existentes. Incluye carga, filtros aplicados, actualización, ausencia de resultados, error y reintento. Las respuestas reemplazadas se abortan y no se presentan como vigentes.

## 2. Indicadores y gráficos

- Seis tarjetas: total, actividades, incidencias, pendientes, finalizados y resolución media de incidencias finalizadas. Porcentaje finalizado cuando hay una base mayor que cero.
- Ocho gráficos: incidencias por mes, zona, estado de registros, tipo, severidad; pendientes por zona; actividades por operador y tipo. Etiquetas y valores visibles; meses en orden cronológico.
- Media inexistente: `—`; cero real: `0 min`; valores positivos menores de un minuto: `<1 min`; demás en minutos, horas o días con hasta un decimal.
- Solo se representan meses devueltos por SQL; una nota explica los meses sin incidencias. Una agrupación vacía no se confunde con un error.

## 3. Filtros y permisos

Inicial: todo el historial autorizado. Fechas, zona y categoría se editan sin consultas hasta **Aplicar filtros**; **Limpiar filtros** vuelve al historial completo. Actualizar/reintentar conserva los filtros aplicados.

En `America/Lima`, mes actual empieza el día 1; últimos tres/doce meses empiezan el día 1 de dos/once meses atrás. Terminan hoy inclusive; se muestran fechas efectivas resueltas por el servidor. Fechas editadas usan periodo personalizado, con extremos opcionales.

Operador: zonas autorizadas existentes, incluso al manipular la URL; técnico/supervisor: todas las zonas o una seleccionada. No se exige iniciar turno para leer reportes. Autenticación reutilizada, perfil activo y RLS; sin `service_role`. Actividades por operador conserva el mismo ámbito autorizado que las demás agrupaciones.

## 4. Archivos creados y modificados

**Creados:** `app/api/cuaderno/reportes/route.ts`, `lib/cuaderno/reports.ts`, `lib/cuaderno/report-types.ts`, `components/reportes/dashboard.tsx`, `components/reportes/charts.tsx` y este reporte.

**Modificados:** `app/(privado)/reportes/page.tsx`, `app/globals.css`, `docs/api-cuaderno.md`, `docs/modelo-funcional.md`, `README.md`. Eliminado `components/ui/pending-module.tsx`, sin consumidores restantes. Seguimiento local en `odd/tasks/dashboard-reportes.md`, fuera del commit.

## 5. Decisiones técnicas

Un endpoint consolidado hace una sola llamada a `resumen_registros`; no consulta filas del historial. Reutiliza nombres de zonas de autenticación y consulta únicamente tipos/perfiles referenciados, en dos lotes como máximo, con el mismo JWT/RLS. Sin caché global privada. Todas las cifras y agrupaciones proceden del mismo resumen filtrado.

SVG/CSS bastan para barras reutilizables y anillo; sin dependencias, 3D ni animaciones. Los nombres no disponibles tienen una etiqueta explícita. El porcentaje y la escala gráfica se calculan sobre agregados, no sobre ocurrencias descargadas. Borrador y filtros aplicados están separados; la identidad de consulta incluye sesión, filtros y revisiones para descartar resultados obsoletos.

## 6. Resultados de validación

| Comprobación | Resultado observado |
|---|---|
| `npm run lint` | Aprobado |
| `npm run typecheck` | Aprobado tras corregir la inicialización tipada de las siete series |
| `git diff --check` | Aprobado |
| Revisión independiente estática | Sin bloqueadores identificados en permisos, filtros, fuente agregada y respuestas obsoletas; no acredita ejecución |

No se ejecutaron `npm test`, pruebas SQL, build, navegador/CUA, capturas, servidores ni carga/concurrencia. No se crearon pruebas nuevas. Estos resultados no acreditan datos reales, permisos en ejecución ni presentación visual.

## 7. Comprobaciones manuales

- [ ] Con técnico/supervisor, abrir `/reportes`: historial completo, seis tarjetas, ocho gráficos, nombres legibles y meses ordenados. Contrastar cifras con los datos de demostración, sin esperar totales fijos.
- [ ] Aplicar zona/categoría/fechas y cada periodo rápido; comprobar límites Lima, coherencia de tarjetas/gráficos y media solo de incidencias finalizadas. Distinguir promedio nulo de cero.
- [ ] Cambiar filtros sin aplicar: no debe cambiar el reporte ni consultar. Aplicar, limpiar, actualizar y reintentar; comprobar que se conserva el alcance aplicado.
- [ ] Con operador, confirmar solo zonas permitidas; una consulta autenticada con `zone` de otra zona debe devolver 403. Sin sesión/perfil activo no debe acceder a datos.
- [ ] Probar periodo sin resultados, filtro solo actividades (sin promedio de incidencias), nombres largos y visualización en portátil/móvil.
- [ ] Con red lenta o desconectada, cambiar filtros aplicados/recargar/cerrar sesión: no mostrar datos de consultas o sesiones anteriores; diferenciar error de ceros. Recuperar conexión y reintentar.
- [ ] Compilar localmente y comprobar que las operaciones 006 y el historial 005 continúan funcionando; la invalidación tras una operación debe refrescar el reporte al consultarlo.

**Pendientes del usuario; no realizadas en esta tarea.** No compartir tokens/credenciales ni utilizar datos personales reales en la demostración.

## 8. Limitaciones y pendientes

Integración real, RLS en ejecución, compilación y revisión visual pendientes. No se optimiza el historial 005 ni se incorporan exportaciones, nuevas reglas SQL o funcionalidades ajenas al alcance. Las consultas de etiquetas son lecturas posteriores al resumen, no una nueva transacción SQL común; pueden usar una etiqueta no disponible si un nombre deja de ser visible.

Se conserva el seguimiento local porque Engram estaba indisponible; espejo pendiente, sin recuperación/reintentos. No se modificaron migraciones, RLS, históricos, pruebas ni dependencias.

Risk: items 2 y 4 (ámbito autorizado de reportes y reconciliación de respuestas asíncronas).

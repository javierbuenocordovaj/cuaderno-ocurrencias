# Historial realista de demostración — 008.2

**Preparado en archivos; SQL no ejecutado.** La carga reemplaza todos los datos operativos anteriores, incluidas las pruebas manuales, en una única transacción. Es exclusiva del prototipo académico y no modifica la aplicación, migraciones, RLS ni estructura.

## Ejecución por el usuario

1. En el proyecto académico correcto, con las migraciones del modelo funcional ya aplicadas, ejecutar **completo como `postgres`** [`historial_realista.sql`](../supabase/demo/historial_realista.sql). Es destructivo: no hay respaldo ni restauración implementados. No ejecutarlo parcialmente ni junto con los antiguos scripts de carga.
2. Si aparece una excepción, no continuar parcialmente: la transacción queda abortada; emitir `ROLLBACK` si el cliente conserva la conexión en ese estado y revisar la causa antes de ejecutar nuevamente el archivo completo.
3. Ejecutar [`verificar_historial_realista.sql`](../supabase/demo/verificar_historial_realista.sql), de solo lectura, inmediatamente después, antes de registrar acciones desde la aplicación. Los contadores de problemas deben ser cero; comprobar los totales siguientes y dos asignaciones vigentes, una por operador.

Las fechas se calculan al ejecutar, en `America/Lima`. Una ejecución durante diciembre de 2026 genera del **1 de diciembre de 2025 al 30 de noviembre de 2026**. La verificación usa el mes y día de su propia ejecución; sus totales iniciales dejan de ser aplicables al añadir registros o ejecutar en otra fecha.

## Datos preparados

| Distribución | Resultado previsto, no medido en la base |
|---|---|
| Ocurrencias | 384: 192 actividades y 192 incidencias |
| Estados | 357 finalizadas (92,97 %) y 27 pendientes (7,03 %) |
| Severidades de incidencias | 96 bajas, 67 medias y 29 altas |
| Cantidades mensuales, desde el mes más antiguo | 28, 34, 30, 36, 29, 33, 31, 35, 27, 32, 38, 31 |
| Pendientes | Solo incidencias, concentradas en los meses recientes |
| Sesiones históricas | 576 cerradas, distribuidas en cuatro bloques mensuales de cuatro días |
| Demostración | 86 asignaciones nuevas: 43 por operador; ninguna sesión iniciada |

Se reutilizan los diez tipos activos, los tres turnos vigentes y las tres zonas ficticias con sus reservorios. Hay maniobras, verificaciones diurnas de cloro, lecturas nocturnas de nivel/presión y coordinaciones. Los topónimos son ficticios y estables por zona; varían pasajes y tramos. Las anotaciones distinguen distribución, monitoreo, mantenimiento, control de pérdidas y técnico, sin crear actores externos. Distribución verifica y maniobra; mantenimiento repara y control de pérdidas puntualiza fugas no visibles.

Las incidencias ordinarias respetan aproximadamente los rangos solicitados: fugas 2–12 h, falta de agua 30 min–8 h, presión 1–6 h y reservorios 1–12 h. Una selección explícita de casos complejos dura 24–72 h. Se incluyen seguimientos en sesiones posteriores y finalización por el operador de la sesión correspondiente; el autor original no cambia. Los pendientes no tienen fecha ni anotación de finalización. Confirmaciones de cierre y relevos del modelo anterior quedan vacíos: la continuidad actual se representa con anotaciones.

## Programación y conservación

Cada operador tiene los tres turnos durante hoy y los trece días siguientes, más la noche anterior: 06:00–14:00, 14:00–22:00 y 22:00–06:00, leídos del catálogo. OP-DEMO-001 usa Zona Centro y OP-DEMO-002 Zona Norte. Son zonas distintas porque el trigger vigente prohíbe también solapamientos por zona. Esta cobertura continua facilita la demostración; **no es una jornada laboral real**. Para ampliar la ventana, volver a ejecutar la carga también elimina las nuevas pruebas operativas.

Solo se actualiza `perfiles.nombre_completo`: Carlos Mendoza, Miguel Torres, Luis Herrera y Roberto Salazar, asociados respectivamente a OP-DEMO-001, OP-DEMO-002, TEC-DEMO-001 y SUP-DEMO-001. No se escriben `auth.users`, credenciales, UUID, códigos, roles ni catálogos. Se aborta antes del borrado si no existen exactamente las cuatro cuentas/perfiles esperados o falta el catálogo necesario.

La limpieza usa un único `TRUNCATE ... RESTRICT` con `anotaciones`, `confirmaciones_cierre`, `relevos_turno`, `ocurrencias`, `sesiones_turno` y `asignaciones_turno`. No hay `CASCADE`, desactivación de triggers ni mecanismos de respaldo, restauración, huellas o auditoría. Una dependencia nueva no incluida hace fallar el borrado, sin ampliarlo automáticamente.

## Verificación y límites

La carga incluye comprobaciones previas y validaciones antes de `COMMIT`: totales, meses, estados, severidades, fechas, autoría/sesión, anotaciones, ausencia de superposiciones, cobertura de demostración y conservación de cuentas y cantidades de catálogos. Las FK y restricciones existentes siguen activas. Una excepción revierte toda la transacción, incluido el borrado y los cambios de nombres.

Validación de esta entrega: revisión estática contra migraciones, catálogos y scripts existentes, más una revisión estática independiente sin bloqueadores detectados; `git diff --check` sin errores, incluyendo comprobaciones individuales de los archivos nuevos. Esto no acredita ejecución en PostgreSQL. **No se ejecutaron SQL, tests, build, servidores ni navegador; no se instalaron dependencias ni se hicieron commit/push.** No se modificó `odd/`. Engram no resolvió la identidad del proyecto; no se reintentó su resolución.

Risk: item 1 (el script suministrado elimina datos operativos existentes; no se ejecutó).

# Validación funcional final — 008.5

**Resultado comunicado por el usuario: 12 de 12 pruebas manuales aprobadas.** Con este resultado se registra el cierre del desarrollo funcional del Cuaderno Digital de Ocurrencias para su alcance académico.

## Objetivo y procedencia

Comprobar el recorrido operativo principal: acceso por rol, inicio de turno, atención y trazabilidad de ocurrencias, cierre conservando pendientes y consulta de información para supervisión.

Las pruebas fueron **realizadas por el usuario**, quien informó resultados satisfactorios en la Tarea 008.5. Este reporte documenta esa declaración; el agente no ejecutó, presenció ni repitió las pruebas. No se recibieron evidencias adjuntas de cada caso y no se inventan capturas, registros técnicos, fechas de ejecución, mediciones ni identificadores de operaciones.

## Alcance y escenario de demostración

Se utilizaron cuentas y datos ficticios del prototipo académico: Carlos Mendoza como operador de Zona Centro, Miguel Torres como operador de Zona Norte y Roberto Salazar como supervisor. La cuenta de Luis Herrera, técnico, no forma parte de las doce pruebas informadas.

El escenario inicial de referencia contempla 384 ocurrencias: 192 actividades y 192 incidencias, con 357 finalizadas y 27 pendientes (Centro 7, Norte 0 y Sur 20). En esta validación el usuario informó expresamente la consulta de siete pendientes de Carlos y el acceso de Miguel sin pendientes. No se consultó la base de datos para revalidar el lote inicial ni se informó un conteo final completo después de las operaciones; no se deducen cantidades finales de registros o finalizaciones al cierre.

El recorrido abarca creación de actividad e incidencia, anotación de seguimiento, consulta, finalización y cierre de turno. Se conserva la regla original de **una sesión por asignación de turno**: finalizar una sesión no habilita reiniciar esa misma asignación. No se implementó la alternativa temporal discutida para ensayos.

## Pruebas funcionales reportadas

Los resultados observados de esta tabla proceden exclusivamente del usuario; no constituyen nuevas comprobaciones del agente.

| N.º | Prueba | Resultado esperado | Resultado observado según el usuario | Estado |
|---|---|---|---|---|
| 1 | Autenticación como Carlos Mendoza | Acceso con la cuenta del operador y su contexto autorizado. | Autenticación satisfactoria como Carlos Mendoza. | Aprobada |
| 2 | Inicio de turno y consulta de 7 pendientes | Ingreso registrado y consulta de los pendientes de Zona Centro. | Inicio satisfactorio y consulta de siete pendientes. | Aprobada |
| 3 | Registro de una actividad operativa | Creación de una actividad vinculada al turno autorizado. | Registro satisfactorio de una actividad operativa. | Aprobada |
| 4 | Registro de una incidencia | Creación de una incidencia con los campos requeridos. | Registro satisfactorio de una incidencia. | Aprobada |
| 5 | Registro de una anotación de seguimiento | Incorporación de una anotación al registro correspondiente. | Anotación de seguimiento registrada satisfactoriamente. | Aprobada |
| 6 | Consulta del historial y filtros | Consulta de antecedentes y aplicación de los filtros existentes. | Historial y filtros revisados satisfactoriamente. | Aprobada |
| 7 | Finalización de una ocurrencia | Cambio a finalizada conservando su trazabilidad. | Finalización satisfactoria de una ocurrencia. | Aprobada |
| 8 | Cierre de turno conservando pendientes | Cierre de la sesión sin finalizar automáticamente todos los pendientes. | Cierre satisfactorio conservando pendientes. | Aprobada |
| 9 | Restricción de reinicio de la misma asignación | Impedir un segundo inicio sobre la asignación ya utilizada. | Restricción de reinicio comprobada satisfactoriamente. | Aprobada |
| 10 | Acceso como Miguel Torres, sin pendientes | Acceso al contexto de Zona Norte y presentación del estado sin pendientes. | Acceso satisfactorio de Miguel, sin pendientes. | Aprobada |
| 11 | Consulta general como supervisor | Consulta general dentro del alcance autorizado del supervisor. | Consulta general satisfactoria como supervisor. | Aprobada |
| 12 | Verificación de reportes actualizados | Reportes que reflejen las operaciones registradas. | Reportes actualizados verificados satisfactoriamente. | Aprobada |

**Resumen:** doce pruebas informadas, doce aprobadas y ningún fallo comunicado en estos casos. La ausencia de fallos reportados no demuestra ausencia de defectos fuera del recorrido evaluado.

## Limitaciones

- Validación funcional manual de un recorrido concreto, no cobertura exhaustiva de casos, roles, dispositivos o condiciones de error. No se informó una matriz de navegadores ni una prueba específica del rol técnico.
- Los datos son ficticios y el alcance es académico. Los resultados no representan desempeño real de una empresa ni conclusiones de investigación de campo.
- No se realizaron pruebas exhaustivas de carga. No se aportan mediciones de rendimiento ni se acreditan auditorías completas de seguridad, concurrencia, disponibilidad o recuperación.
- No se acredita preparación para producción. Un uso fuera del alcance académico exigiría una evaluación y validación específicas.
- En esta entrega el agente realizó únicamente revisión documental y `git diff --check`; no ejecutó SQL, build, tests, servidores ni navegador. No modificó aplicación, base de datos, reglas, permisos, dependencias ni `odd/`; no realizó commit ni push.

## Conclusión del desarrollo

Se considera **finalizado el desarrollo funcional del prototipo para el alcance académico descrito**, conforme a las doce pruebas manuales aprobadas que comunicó el usuario. Se mantienen las funcionalidades existentes y la restricción de una sesión por asignación, sin incorporar nuevos mecanismos de reinicio.

Este cierre registra el resultado funcional informado, no una certificación para producción ni pruebas adicionales realizadas por el agente. La preparación y el ensayo de la sustentación siguen siendo actividades distintas de este cierre y no se presentan aquí como ejecutados.

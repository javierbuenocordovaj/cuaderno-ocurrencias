# Guion de demostración — siete minutos

**Escenario ficticio académico, no resultados reales de una empresa ni de una investigación de campo.** Mostrar cómo el cuaderno reúne pendientes, documenta acciones, conserva continuidad entre turnos y permite supervisar por zona.

**Preparación obligatoria:** seguir [la preparación](preparacion-demostracion.md). Falta `supabase/demo/historial_demo_pendientes.sql` en el repositorio: no ensayar un reinicio distinto ni considerar reproducible el escenario hasta incorporar el original autorizado. Se esperan 384 ocurrencias, 27 pendientes (Centro 7 / Norte 0 / Sur 20) y ningún turno actual iniciado.

## Cronómetro

| Paso | Intervalo | Duración |
|---|---|---|
| 1. Autenticación | 0:00–0:30 | 30 s |
| 2. Inicio de turno | 0:30–1:15 | 45 s |
| 3. Registro de incidencia | 1:15–2:15 | 1 min |
| 4. Seguimiento y consulta | 2:15–3:15 | 1 min |
| 5. Finalización | 3:15–4:00 | 45 s |
| 6. Cierre de turno | 4:00–5:00 | 1 min |
| 7. Segundo operador | 5:00–5:30 | 30 s |
| 8. Supervisor y reportes | 5:30–7:00 | 1 min 30 s |
| **Total** | **0:00–7:00** | **7 min** |

Dentro de la sustentación: once minutos de exposición + siete de demostración + dos de margen = veinte. La presentación ante el jurado, descripción del proyecto, realidad problemática, formulación del problema, objetivos, metodología, arquitectura, resumen de implementación, conclusiones y recomendaciones pertenecen a la exposición; no repetirlos extensamente durante el software. Preparar los textos para pegarlos con rapidez y ensayar las transiciones sin cambiar las credenciales ni los datos iniciales.

## 1. Autenticación — 30 segundos

**Acción:** ingresar como Carlos Mendoza con `operador.manana@example.com` y la contraseña existente, sin exponerla al jurado.

**Decir:** «Cada usuario ingresa con sus credenciales. El operador trabaja en su zona; técnico y supervisor consultan la información que les corresponde».

**Datos:** correo anterior y contraseña privada, no incluida en este guion.

**Esperado:** identidad de Carlos, Zona Centro, estado listo para iniciar y pestaña Pendientes. No se muestra una salida histórica como si perteneciera al turno actual.

## 2. Inicio de turno — 45 segundos

**Acción:** mostrar Zona Centro y el turno/horario asignados; pulsar **Iniciar turno**. Señalar el ingreso automático y los siete pendientes heredados, incluidos los de otros autores.

**Decir:** «Al iniciar, el sistema registra mi ingreso y presenta los pendientes de la zona. No dependo de recordar qué dejó el operador anterior».

**Datos:** ninguno adicional; no editar zona, autor ni hora.

**Esperado:** turno iniciado, ingreso real y siete pendientes. El horario depende de la franja vigente de Lima; no presentar al usuario como limitado a un turno de mañana por el nombre de su correo.

## 3. Registro de incidencia — un minuto

**Acción:** abrir **Nuevo registro**, introducir los datos y pulsar **Registrar**. Volver al cuaderno para localizar el nuevo pendiente.

| Campo | Valor |
|---|---|
| Categoría | Incidencia |
| Tipo | Fuga de agua |
| Severidad | Media |
| Ubicación | Sector Brisa de Papel, pasaje 5. |
| Descripción | Se verifica fuga de agua potable en la vía pública. |
| Motivo | Reporte recibido de central de monitoreo. |

**Decir:** «El registro identifica qué ocurrió, dónde y por qué se reportó. El sistema vincula al operador, la zona y el momento del registro».

**Esperado:** confirmación de registro, una nueva ocurrencia pendiente de Carlos y ocho pendientes en Centro, si se parte del escenario inicial sin otras operaciones. Los seguimientos no se cuentan como nuevas ocurrencias.

## 4. Seguimiento y consulta — un minuto

**Acción:** abrir **Ver detalle** de la nueva fuga. Seleccionar **Agregar seguimiento**, guardar el texto siguiente y mostrarlo en la cronología. Abrir los filtros, buscar por `Sector Brisa de Papel, pasaje 5` y aplicar; limpiar los filtros antes del siguiente paso.

**Dato de seguimiento:**

> Se comunica la incidencia a monitoreo y se coordina con mantenimiento la reparación del tramo afectado.

**Decir:** «Distribución verifica y coordina; mantenimiento realiza la reparación. Cada anotación conserva quién actuó y cuándo, sin reemplazar el registro original».

**Esperado:** anotación con Carlos como responsable y fecha real; la fuga sigue pendiente. El filtro facilita encontrarla y el detalle conserva el registro y sus acciones. No afirmar que esta fuga ya fue reparada: aquí solo se coordinó la atención.

## 5. Finalización de una ocurrencia — 45 segundos

**Acción:** localizar la incidencia **histórica** pendiente de Centro identificada en la preparación, distinta de la fuga recién creada. Abrir el detalle, seleccionar **Finalizar ocurrencia**, escribir una solución coherente, confirmar y mostrar **Finalizada** en el detalle o en Historial.

**Datos:** para una fuga histórica adecuada, usar:

> Mantenimiento comunica la reparación del tramo afectado. Distribución realiza la apertura gradual y comprueba presión estable y restablecimiento del servicio.

Si se preparó otro tipo de incidencia, redactar antes del ensayo una solución que corresponda a su descripción; no pegar un texto de reparación en un problema de comunicación o una verificación sin reparación. Presentar la atención como parte del escenario ficticio, no como un trabajo real realizado.

**Decir:** «La finalización deja una solución identificable y su responsable. El caso sale de Pendientes, pero permanece disponible como antecedente».

**Esperado:** una histórica pasa de pendiente a finalizada; Centro vuelve a siete pendientes, incluida la nueva fuga. El historial conserva la anotación de finalización y la fecha real. No modificar la nueva fuga para simular una reparación que aún no se documentó.

## 6. Cierre de turno — un minuto

**Acción:** volver a Pendientes sin filtros y pulsar **Finalizar turno**. Revisar la lista; marcar un registro para mostrar la selección y los contadores de uno por finalizar y seis pendientes. **No confirmar una finalización sin atención coherente:** en el recorrido base, desmarcarlo y cerrar con cero finalizaciones adicionales y siete pendientes. Marcar la confirmación y pulsar **Confirmar cierre**; mostrar la salida registrada.

**Datos:** selección revisada y checkbox de confirmación. La finalización al cierre usa el texto automático existente; no hay un campo de solución personalizada en ese modal.

**Decir:** «El cierre permite finalizar los registros atendidos y dejar los demás al siguiente turno. En este recorrido conservo estos siete pendientes; cerrar el turno no significa que todas las incidencias estén resueltas».

**Esperado:** contadores responden a la selección; el cierre registra la salida, no cierra la cuenta del usuario y conserva siete pendientes de Centro. Si en otro ensayo se desea confirmar una finalización adicional al cierre, documentar primero una atención coherente y ajustar los conteos esperados; no seleccionar registros solo para completar el recorrido.

## 7. Segundo operador — 30 segundos

**Acción:** cerrar sesión mediante la cabecera e ingresar como Miguel Torres con `operador.tarde@example.com`. Mostrar Zona Norte, cero pendientes y la disponibilidad de **Iniciar turno**; no es necesario iniciar su turno para este paso.

**Decir:** «Miguel consulta la zona que tiene asignada. Norte no tiene pendientes, aunque otras zonas sí: la interfaz prioriza su contexto operativo».

**Datos:** correo de Miguel y contraseña existente, privada.

**Esperado:** **Sin ocurrencias pendientes** y estado listo para iniciar. El acceso adicional del estado vacío a Nuevo registro solo aparece después de iniciar un turno vigente; no prometerlo antes de ese ingreso.

## 8. Supervisor y reportes — un minuto y treinta segundos

**Acción:** cerrar sesión e ingresar como Roberto Salazar (`supervisor@example.com`). Mostrar Historial como vista inicial y consultar las zonas. Ir a Reportes y mantener **Todo el historial**, todas las zonas permitidas y todas las categorías; aplicar si se cambió algún filtro. Mostrar indicadores, gráfico mensual, distribución zonal/estados y resolución media, sin recorrer todos los gráficos ni todas las combinaciones.

**Decir:** «La supervisión reúne el historial de las zonas, diferencia actividades e incidencias y permite seguir pendientes, finalizaciones y tiempos de atención. Estos datos son ficticios; el volumen registrado no mide por sí solo la productividad laboral».

**Datos:** correo y contraseña privada de Roberto; filtros anteriores. No usar «Últimos doce meses» como equivalente exacto al lote histórico: ese periodo incluye el mes actual y puede excluir el mes más antiguo del lote.

**Esperado del recorrido base:** 385 ocurrencias (192 actividades y 193 incidencias), 358 finalizadas y 27 pendientes: Centro 7, Norte 0 y Sur 20. Se añadió una incidencia y se finalizó una histórica; el seguimiento y el cierre sin selección no crearon ocurrencias adicionales. Usar **Actualizar reporte** si hace falta y confirmar los valores reales antes de explicarlos; si hubo otras operaciones, no afirmar estas cantidades como medidas. La resolución media refleja las fechas de los registros ficticios, no un resultado de campo ni una mejora causal demostrada.

## Si ocurre un problema técnico

Preparar manualmente las capturas indicadas en [preparación y contingencias](preparacion-demostracion.md#contingencias). Ante fallos de Internet, autenticación, turno ya finalizado o aplicación local no disponible, pasar a esa evidencia, explicar qué se esperaba mostrar y no superar el tiempo global. No reiniciar datos, reabrir turnos, cambiar permisos ni depurar en vivo frente al jurado. No repetir una escritura de resultado incierto sin comprobar antes el estado.

## Estado de preparación

Guion y aritmética revisados estáticamente; no cronometrado ni recorrido en navegador. Los resultados descritos son expectativas condicionadas al escenario inicial y al recorrido base. Falta incorporar el script original solicitado, verificar el escenario en Supabase, preparar las capturas, compilar/iniciar manualmente y ensayar las transiciones y los siete minutos. El agente no ejecutó ninguna de esas acciones.

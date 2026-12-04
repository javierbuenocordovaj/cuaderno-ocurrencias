# Ajustes de interfaz operativa

**Implementados en código; validación visual manual pendiente.** Se compactaron «Nuevo registro» y «Cerrar turno» sin cambiar reglas, solicitudes, endpoints, autenticación, permisos ni SQL. No se añadieron dependencias.

**Continuación 008.3:** se conserva la implementación anterior. El usuario informó que revisó visualmente el formulario y lo encontró satisfactorio; no se presenta esa revisión como una validación realizada por el agente. Los nuevos ajustes de cuaderno y reportes quedan pendientes de validación manual.

**Personalización del operador — 008.3:** Pendientes es ahora su vista inicial y el destino tras un inicio de turno confirmado. Técnico y supervisor conservan Historial como vista inicial. Los datos se mantienen intactos: Centro 7, Norte 0 y Sur 20 pendientes son cantidades informadas por el usuario, no consultadas ni verificadas en esta entrega.

**Correcciones finales — 008.3.4:** solo se ajustaron la cabecera móvil y las fechas presentadas en la barra de turno. El resto de las implementaciones anteriores se conserva.

## Resumen de cambios

- **Nuevo registro:** operador junto al título; se elimina la tarjeta que repetía zona y turno. El resumen compartido conserva zona, turno, estado, ingreso y acciones, con menor espaciado únicamente en esta pantalla. Se reduce la ayuda, el padding del formulario y la separación entre campos.
- **Formulario:** categoría y tipo en dos columnas; ubicación ocupa una fila completa. Descripción de tres líneas y motivo de dos, ambos redimensionables. Se conserva la condición existente que muestra severidad solo en incidencias. Acciones secundarias primero y acción principal al final, alineadas a la derecha en laptop.
- **Cerrar turno:** modal más estrecho, encabezado y datos del turno compactos; pendientes con checkbox, descripción completa y metadatos inferiores. Categoría y severidad reutilizan las etiquetas y colores existentes. Se destacan los dos contadores de finalizaciones y pendientes; confirmación y textos de ayuda más breves.
- **Cuaderno — 008.3:** filtros contraídos al entrar, resumen de filtros aplicados siempre visible y todos los controles anteriores conservados. Estado junto a categoría en la tabla, etiquetas de categoría/estado/severidad, encabezados completos y tabla desplazable con teclado. Paginación y detalle conservan sus handlers.
- **Reportes — 008.3:** filtros contraídos con resumen visible, cabeceras y seis indicadores moderadamente compactados. Se conservan los ocho gráficos, sus series y todos los cálculos.

## Archivos

| Archivo | Cambio |
|---|---|
| `components/cuaderno/new-record.tsx` | Organización del formulario, contexto, textos y botones |
| `components/cuaderno/close-shift.tsx` | Presentación del modal, lista, etiquetas y resumen |
| `components/cuaderno/notebook-screen.tsx` | Panel de filtros nativo, resumen y presentación del historial (008.3) |
| `components/cuaderno/shift-summary.tsx` | Navegación posterior al inicio; fechas de la sesión correspondiente a la asignación (008.3.4) |
| `components/layout/workspace.tsx` | Cabecera antes de la navegación en el documento; mismas acciones y opciones (008.3.4) |
| `app/(privado)/cuaderno/page.tsx` | Límite Suspense para la lectura del parámetro de navegación |
| `components/reportes/dashboard.tsx` | Panel de filtros nativo y organización visual de reportes (008.3) |
| `app/globals.css` | Estilos exclusivos de las interfaces operativas y ajustes responsive |
| `docs/reporte-ajustes-ui-operativa.md` | Este reporte, creado |

## Decisiones de diseño

- Mantener la paleta, tarjetas, botones y etiquetas actuales. Los selectores `.new-record` y `.closure-layout` aíslan los ajustes; `:has()` permite compactar el resumen y el contenedor del modal sin modificar los componentes compartidos ni su API.
- Priorizar densidad sin ocultar las descripciones de los pendientes. La lista tiene desplazamiento propio y las ubicaciones largas pueden partirse en varias líneas.
- Hasta 540 px, el formulario y los botones pasan a una columna; los controles del formulario usan texto de 16 px y los botones un mínimo de 44 px de altura. El contexto del cierre pasa a una columna hasta 360 px.
- Conservar etiquetas de campos, checkboxes nativos, foco visible y el diálogo existente con título asociado, Escape y control de cierre durante operaciones. El orden visual de los botones coincide con su orden en el documento. Los contadores se anuncian mediante una región de estado.
- En los ajustes visuales iniciales se mantuvieron intactos estados, efectos, handlers, validaciones, campos enviados, selección, restricciones por vencimiento, confirmación obligatoria y manejo de errores/resultados inciertos. La personalización posterior solo añade la selección inicial y navegación de pestaña solicitadas, sin alterar las operaciones existentes.
- **008.3:** usar `<details>`/`<summary>` sin atributo `open`, estado React adicional ni callbacks de apertura. Los formularios permanecen montados al contraer; abrir/cerrar no modifica las claves ni dependencias de consulta. Los resúmenes proceden de `filters` y de los filtros aplicados/resueltos del reporte, nunca de `draft`; se distingue la categoría de los tipos homónimos cuando hace falta.
- **008.3:** aislar estilos en `.compact-workspace`, `.notebook-screen` y `.reports-screen`, sin retocar el formulario aprobado. Mejorar el contraste secundario, conservar mensajes importantes y mantener la advertencia de que volumen de registros no equivale a productividad. El ancho de la tabla se contiene mediante su propio desplazamiento horizontal, sin ocultar contenido en `body`.

## Personalización del operador — 008.3

- La vista se deriva del rol antes de construir la primera consulta: Pendientes para operador e Historial para técnico/supervisor. No se consulta hasta tener token y rol, ni se carga Historial primero para luego cambiar de pestaña. El endpoint y su alcance autorizado se reutilizan sin cambios; no se añade un filtro por autor.
- Tras resolverse correctamente `operate({ action: "start" })`, se navega a `/cuaderno?tab=pending`. Ese destino fuerza Pendientes incluso si el operador estaba en Historial. Una selección manual posterior retira el parámetro y deja disponibles ambas pestañas. Se conservan los controles y el comportamiento de filtros/paginación; el cambio manual de pestaña sigue reiniciando página y filtro de estado como antes.
- La cantidad destacada usa `data.total`, no el tamaño de la página ni `account.pending.length`. Sin filtros representa todos los pendientes autorizados; con filtros se indica «con filtros». No se incluyen conteos fijos de demostración ni se hacen consultas adicionales para contar.
- Con cero pendientes se muestra **«Sin ocurrencias pendientes»** y, mediante `useOperationalAccess().writable`, un acceso a **Nuevo registro** solo si el operador puede registrar con su turno vigente. Si los filtros no encuentran coincidencias se muestra «Sin pendientes con estos filtros» y una acción para limpiarlos, sin confundir ese resultado con una zona vacía. El acceso existente del menú se conserva.
- Los paneles siguen contraídos por defecto y no se modifican los estilos previamente aprobados. El estado vacío es compacto y el contador mantiene el lenguaje visual existente. Se incorpora Suspense alrededor del cuaderno según la guía local de Next.js para `useSearchParams`; no se modifica autenticación ni autorización.

## Correcciones finales de usabilidad — 008.3.4

- **Cabecera móvil:** identidad de la aplicación, usuario y cierre de sesión antes del menú, tanto en la disposición visual como en el documento. Hasta 800 px, las opciones usan una cuadrícula adaptable con iconos de 18 px y etiquetas completas que pueden ocupar varias líneas, sin scroll horizontal del menú. Navegación con altura mínima de 56 px y cierre de sesión de 44 px. Se oculta únicamente la marca duplicada del antiguo bloque de navegación y el subtítulo secundario; la identidad principal permanece visible también por debajo de 680 px.
- **Escritorio:** las áreas de CSS Grid mantienen la barra lateral de 228 px, cabecera arriba a la derecha y contenido debajo; se conservan los estilos y las dimensiones previas. No se duplican controles ni se cambia la selección de opciones por rol o el funcionamiento del cierre de sesión.
- **Causa de las fechas incorrectas:** `account.shift_session` puede representar la última sesión histórica. La presentación anterior mostraba su salida antes de comprobar estado o coincidencia con `assignment.id`. La corrección es local a `ShiftSummary`; no modifica el modelo de cuenta ni sus consultas.
- **Por estado:** listo para iniciar muestra zona, turno, rango programado en Lima y estado, sin fechas históricas; iniciado muestra el ingreso de la sesión que coincide con la asignación; finalizado muestra ingreso y salida solo de esa misma asignación. Sin asignación no se presentan fechas de sesiones anteriores. Para una sesión vencida que sigue abierta se conserva el contexto de esa sesión, su ingreso y la acción existente de finalizar turno vencido. Un cierre administrativo de la asignación actual muestra ingreso, cierre administrativo y «Salida no registrada», sin inventar una salida real. Los handlers, estados y condiciones existentes de las acciones no cambian.
- **Ajuste final del horario:** la etiqueta programada muestra únicamente `HH:mm – HH:mm`, sin «Programado» ni fechas repetidas. Si el final corresponde a otra fecha de `America/Lima`, añade discretamente «(día siguiente)»: `22:00 – 06:00 (día siguiente)`. Se reutiliza `formatDate(..., true)` sin modificar el formateador compartido; las fechas y horas reales de ingreso, salida y cierre administrativo permanecen intactas. Cambios limitados a `shift-summary.tsx`, una clase visual en `app/globals.css` y este reporte.

## Validaciones ejecutadas

| Comprobación | Resultado observado |
|---|---|
| `npm run lint` | Aprobada, salida 0 |
| `npm run typecheck` | Aprobada, salida 0; generación de tipos y `tsc --noEmit` |
| `git diff --check` | Aprobada, salida 0 |
| Revisión estática del diff | Presentación y navegación frontend solicitadas; sin cambios de backend ni datos |

Las tres validaciones se ejecutaron también para la continuación 008.3, su personalización por rol y las correcciones 008.3.4, incluido el ajuste final de formato horario, todas con salida 0. Para 008.3.4 se revisaron estáticamente el orden del documento, las reglas responsive y la selección de fechas por estado/asignación; no se afirma reproducción ni comprobación en navegador. No se ejecutaron tests ni build, por restricción expresa. No se añadió infraestructura de pruebas. Lint y typecheck no acreditan apariencia ni comportamiento real en navegador. El modo de revisión RDD estaba desactivado globalmente en la etapa anterior; no se modificó ni se invocó su revisión en esta continuación.

## Limitaciones y pendientes manuales

**No se abrió navegador ni se realizó validación visual o manual.** El ajuste de los contenedores mediante `:has()` depende de su soporte en el navegador; sin él permanecen las dimensiones compartidas anteriores. Queda pendiente comprobar:

- Laptop y móvil: densidad, legibilidad, ajuste de nombres/ubicaciones largas, ausencia de desbordamientos y tamaño de los controles.
- Nuevo registro: categorías, severidad condicional, desplazamiento con teclado virtual, errores, guardado y navegación de cancelar/registrar otra ocurrencia.
- Cierre: cero y muchos pendientes, descripciones largas, selección y actualización de contadores, confirmación, turno vencido y mensajes de error/carga.
- Teclado y lector de pantalla: orden de Tab, foco visible, lista desplazable, anuncio de contadores, Escape y retorno del foco al cerrar el modal.
- **Cuaderno y reportes — 008.3:** comprobar que ambos paneles empiezan contraídos, conservan valores editados al abrir/cerrar y distinguen borradores de filtros aplicados. Verificar con la pestaña de red que expandir/contraer no genera solicitudes; esta comprobación no se ejecutó.
- **Cuaderno — 008.3:** comprobar todos los filtros, cambio de pestañas, estado y etiquetas, encabezados completos, desplazamiento interno con teclado, paginación y acceso al detalle; probar búsqueda y nombres largos en móvil sin desbordamiento de página.
- **Reportes — 008.3:** revisar seis indicadores y ocho gráficos, filtros rápidos/personalizados, resumen visible, estados vacíos/errores, contraste y áreas táctiles. Los cálculos y las series se conservaron por inspección del diff, sin pruebas de ejecución.
- **Personalización — 008.3:** operador entra directamente a Pendientes, también tras iniciar turno desde Historial u otra pantalla; un inicio fallido no debe redirigir. Técnico/supervisor deben entrar a Historial. Comprobar pendientes de distintos autores, total y paginación, conservación de filtros y ausencia de consulta histórica inicial en la pestaña de red. Con los datos informados, revisar Centro 7, Norte 0 con el vacío solicitado y Sur 20 según la zona autorizada; no se accedió a Supabase ni se cambiaron asignaciones para comprobarlo. Verificar que Nuevo registro aparece en el vacío solo con turno vigente y que un resultado vacío por filtros se distingue de cero pendientes zonales.
- **008.3.4:** revisar cabecera y navegación en móviles de 320–800 px, nombres largos, etiquetas completas, foco/orden de Tab y áreas táctiles; confirmar que el escritorio conserva su diseño. Comprobar listo para iniciar con una sesión anterior cerrada o administrativamente cerrada, sesión actual iniciada/finalizada, ausencia de asignación y sesión vencida abierta. Verificar `06:00 – 14:00` y `14:00 – 22:00` sin nota adicional, `22:00 – 06:00 (día siguiente)` con indicación discreta y las fechas reales de ingreso/salida sin cambios; nunca atribuir una salida histórica a la asignación actual. Ninguno de estos escenarios se validó manualmente por el agente.

Sin commit ni push. `odd/` preexistente permanece sin modificaciones. La identidad de proyecto de Engram no pudo resolverse en esta sesión; la memoria no está disponible y no se reintentó su resolución en 008.3.

Risk: none (presentación y navegación frontend solicitadas; sin cambios de reglas de negocio, permisos ni contratos compartidos).

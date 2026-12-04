# Modelo funcional 003.2

El cuaderno centraliza ingresos, actividades, incidencias, acciones y salidas. **El usuario informa que las migraciones están aplicadas; esta etapa no las modifica ni vuelve a ejecutarlas.** Las correcciones finales y sus límites están en [la revisión 003.3](reporte-revision-modelo-funcional.md); el [reporte 003.2](reporte-actualizacion-modelo-funcional.md) conserva los antecedentes.

## Flujo operativo

1. Supabase Auth identifica al usuario existente con correo y contraseña. El código ficticio identifica al trabajador, NO reemplaza la contraseña ni convierte el DNI en credencial.
2. `iniciar_turno()` descubre una única asignación vigente, registra el ingreso con reloj del servidor y devuelve los pendientes de la zona.
3. Un mismo formulario registra `actividad` o `incidencia`; el tipo determina la categoría. Las incidencias requieren severidad `baja`, `media` o `alta`; las actividades no la admiten.
4. Los seguimientos agregan anotaciones; nunca sobrescriben al autor original. Finalizar agrega una anotación y fija autor/fecha automáticamente, sin confirmaciones externas.
5. El cierre finaliza únicamente los IDs seleccionados expresamente. Omitir un pendiente lo mantiene pendiente; los ya finalizados no se reabren ni se vuelven a finalizar. Sin registros también se permite cerrar inmediatamente.

Las etapas 004–006 agregan autenticación, navegación, inicio de turno, historial/pendientes con filtros, alta, seguimiento, finalización y cierre operativo. Reportes/dashboard permanecen pendientes. No hay derivaciones, gestión administrativa de horarios ni relevo obligatorio.

## Horario y sesión no son lo mismo

| Concepto | Regla |
|---|---|
| Programación | Mañana 06–14, Tarde 14–22, Noche 22–06 del día siguiente, `America/Lima` |
| Ingreso/salida | Instantes reales `timestamptz`, obtenidos desde PostgreSQL |
| Nuevas asignaciones | Ocho horas exactas del catálogo vigente; sin solapamiento por operador ni zona; extremos `[inicio, fin)` |
| Historial anterior | Conserva horas, IDs y asignaciones originales, incluso superposiciones antiguas; no se normaliza retroactivamente |
| Inicio | Solo dentro de la asignación vigente única y del catálogo nuevo; una sesión por asignación; una abierta por operador y por zona |
| Escritura | Perfil operador activo, zona activa, sesión abierta propia y asignación todavía vigente |
| Cierre tardío | Permite registrar salida después del horario, pero no realizar nuevas finalizaciones fuera de vigencia. Enviar selección vacía y conservar pendientes |

Una sesión olvidada ya vencida no bloquea el siguiente ingreso: `iniciar_turno()` marca `cierre_administrativo` en las sesiones vencidas que ocupan al operador o su zona de destino. Ese timestamp indica detección administrativa, NO salida real; `salida` queda `NULL` y los pendientes no cambian. Se libera también una sesión del mismo operador en otra zona. Las zonas afectadas se bloquean ordenadas por UUID. No hay cron ni permisos adicionales para técnico/supervisor.

Una sesión todavía vigente no se libera automáticamente. Una sesión administrativamente cerrada no admite escrituras ni cierre posterior normal: la hora de salida perdida permanece desconocida. Antes de que otro inicio la libere, el cierre tardío propio sigue permitido sin nuevas finalizaciones. No se permite reiniciar una asignación ya usada aunque se haya cerrado temprano.

## Datos y conservación

```mermaid
erDiagram
  perfiles ||--o{ asignaciones_turno : programa
  zonas ||--o{ asignaciones_turno : ubica
  turnos ||--o{ asignaciones_turno : horario
  asignaciones_turno ||--o| sesiones_turno : asistencia
  sesiones_turno |o--o{ ocurrencias : registra
  tipos_ocurrencia ||--o{ ocurrencias : clasifica
  reservorios |o--o{ ocurrencias : referencia
  ocurrencias ||--o{ anotaciones : historial
  sesiones_turno |o--o{ anotaciones : actualiza
  ocurrencias ||--o{ confirmaciones_cierre : legado
  zonas ||--o{ relevos_turno : legado
```

Las diez tablas originales permanecen; solo se agrega `sesiones_turno`. La fuente del registro es `ocurrencias`, compartida por actividades e incidencias; `anotaciones` es su historial inmutable. Las vistas no crean copias de registros. Los catálogos históricos conservan sus IDs y etiquetas; las búsquedas nuevas deben usar ID y categoría o `vigente`, no asumir que el nombre de turno es único entre versiones.

| Tabla | Cambio |
|---|---|
| `perfiles` | Código de trabajador opcional, único; Auth y roles se mantienen |
| `zonas`, `reservorios` | Estructura conservada; lectura limitada por zona |
| `turnos` | Tres filas vigentes nuevas; filas antiguas intactas; catálogo versionado inmutable |
| `asignaciones_turno` | Estructura e historial conservados; trigger prospectivo y prohibición de actualizar/eliminar |
| `tipos_ocurrencia` | Diez tipos nuevos, categoría y nombres únicos dentro de categoría; los tipos anteriores se preservan |
| `ocurrencias` | Sesión, categoría, motivo, severidad, finalizador/fecha, estado y tipo anteriores, marcador legado |
| `anotaciones` | Sesión y clase de evento; preserva descripción, actor, fecha y estado resultante anteriores |
| `confirmaciones_cierre`, `relevos_turno` | Evidencia de solo lectura; funciones de escritura anteriores revocadas para usuarios de aplicación |
| `sesiones_turno` | Nueva; vínculo único con asignación, ingreso/salida efectivos y cierre administrativo separado |

### Conversión explícita, nunca inferida

La migración incluye `conversion_0032`, una tabla temporal vacía. Cada registro anterior necesita una correspondencia aprobada hacia un tipo nuevo y severidad cuando corresponda. Si falta una fila o la solución anterior no tiene exactamente una anotación con autor/fecha coincidentes, la transacción **ABORTA antes de alterar el modelo**. No se sustituye al solucionador por creador ni confirmante. No se conoce todavía si los datos remotos cumplen estas condiciones: no se han inspeccionado.

| Estado anterior | Estado nuevo | Evidencia |
|---|---|---|
| `pendiente`, `en_atencion` | `pendiente` | `estado_anterior` conserva la distinción; anotaciones intactas |
| `solucionada_por_confirmar`, `cerrada` | `finalizada` | Finalizador de la anotación de solución; finalización en `fecha_solucion`; la anterior `fecha_cierre` se conserva |

No se inventan motivos, ingresos ni salidas antiguos: los registros convertidos tienen `modelo_legacy=true`, sesión y motivo nulos. Los nuevos exigen sesión y motivo. `tipo_anterior_id` permite reconstruir el catálogo previo. Las confirmaciones y los JSON de relevo existentes no se reescriben. La transformación interpreta «solución registrada» como finalización funcional; requiere revisión humana antes de aplicar.

## Seguridad en tres capas

- **Presentación:** interfaz inicial con sesión persistente de Supabase, guard de navegación, roles y pendientes. Consume `/api/cuenta` y `/api/cuaderno`; no autoriza escrituras por sí sola.
- **Servidor:** valida el bearer con `auth.getUser`, comprueba perfil activo y rol, restringe filtros de zona y usa un cliente nuevo por petición con la clave publicable y el JWT del usuario. Sin caché de respuestas privadas ni sesiones globales.
- **PostgreSQL:** RLS delimita lecturas; tablas con SELECT únicamente para `authenticated`; las mutaciones pasan por RPC `SECURITY DEFINER`, `search_path=''`, actor derivado de `auth.uid()`, reloj del servidor y bloqueos. Helpers privados de mutación sin EXECUTE para usuarios.

| Rol | Consulta | Mutación |
|---|---|---|
| Operador | Zonas de su asignación vigente; sin asignación vigente, última zona con ingreso registrado | Solo sesión propia vigente de su zona; salida tardía sin cambios operativos |
| Técnico | Todas las zonas, historial y reportes | Ninguna |
| Supervisor | Todas las zonas y consolidación por operador | Ninguna |

La regla de lectura fuera de horario es una decisión explícita: evita entregar permanentemente todas las zonas históricamente asignadas. Si se requiere otra política, debe revisarse antes de aplicar. El operador que nunca tuvo asignación vigente ni ingreso no consulta datos operativos.

La lectura de perfiles exige que el **solicitante** tenga perfil activo, incluida la lectura de su propia fila; Auth por sí solo no habilita acceso. Los lectores activos autorizados pueden resolver nombres de responsables históricos inactivos.

Programación e inicio bloquean perfil y luego zonas (ordenadas cuando hay varias); mutaciones y cierre bloquean zona, sesión y finalmente registro. Los índices únicos cierran la carrera de doble inicio. Cada RPC es transaccional. Se exige `READ COMMITTED`; la concurrencia real sigue pendiente de prueba.

## Consultas y estadísticas

`cuaderno_eventos` une ingresos, creaciones, seguimientos, finalizaciones y salidas sin insertar un diario redundante. Orden estable: fecha, evento e ID. El filtro de operador del diario identifica al actor del evento, mientras que en registros/reportes identifica al creador original. Cada evento operativo distingue `estado_historico` de `estado_actual`. En seguimientos/finalizaciones, el histórico es `anotaciones.estado_resultante` inmutable (incluye valores legados originales); el actual es `ocurrencias.estado`. Una creación queda históricamente pendiente aunque después finalice. Inicio, salida real y `cierre_administrativo` no tienen estado de ocurrencia. Este último se etiqueta como detección de sesión vencida, no como salida del operador; `operador_id` identifica al titular de la sesión, no a quien ejecutó un cierre real. El filtro `state` sigue refiriéndose al estado actual.

`reporte_registros` mantiene exactamente una fila por registro. `resumen_registros` calcula totales, categorías, estados, incidencias por zona/tipo/severidad/mes, actividades por operador/tipo, pendientes por zona y resolución media en segundos **exclusivamente de incidencias finalizadas**. Las actividades y las incidencias pendientes no aportan a esa media, ni siquiera al filtrar por actividad. Sin incidencias finalizadas devuelve `null`, no cero. Los meses sin incidencias no generan fila: el consumidor puede completar ceros.

Los filtros comunes admiten fechas inclusivas, horas Lima por minuto (incluido 22:00–06:00), zona, operador, turno, categoría, tipo, estado y severidad. Los resultados detallados se paginan; el agregado no se calcula sobre una página. **Cantidad de registros no equivale a productividad laboral.**

## Identificación y límites

Se conservan las cuatro cuentas y sus credenciales de Auth; no se guardan contraseñas en perfiles. Códigos de demo: `OP-DEMO-001`, `OP-DEMO-002`, `TEC-DEMO-001`, `SUP-DEMO-001`. Login directo por código queda postergado: requeriría resolver código→identidad sin permitir enumeración y con límites de intentos. La primera versión mantiene correo y contraseña; no usa DNI.

PostgreSQL 15+ es necesario por `security_invoker` en vistas. Los administradores propietarios conservan sus facultades habituales de escritura para cargas ficticias controladas; la aplicación no recibe estas facultades.

## Consulta del cuaderno — etapa 005

`/cuaderno` muestra una fila por ocurrencia, con fecha/hora Lima, nombres legibles, búsqueda sobre ubicación/descripción y filtros de fecha, zona, categoría, tipo, estado y operador (este último solo en perfiles de consulta global). Historial/Pendientes reutilizan tabla y filtros; no es necesario iniciar un turno para consultar el historial que RLS permita. Los operadores conservan el resumen compacto y el inicio de turno existentes; técnicos y supervisores no muestran acciones operativas.

El detalle muestra información original y línea de tiempo de creación, seguimientos y finalización, con cada responsable y el estado histórico. Desde la etapa 006, un operador con sesión propia vigente de esa zona puede agregar acciones y finalizar pendientes, sin editar el original; otros perfiles mantienen lectura. Las anotaciones no incrementan el total de ocurrencias. Ver contrato y limitaciones en [API](api-cuaderno.md) y [reporte 005](reporte-cuaderno-historial.md).

## Operaciones de la jornada — etapa 006

El alta usa el catálogo activo y crea un pendiente; la zona, autor y hora se derivan de sesión/DB. Los seguimientos y finalizaciones exigen una descripción; finalizar además requiere confirmación explícita. Tras un cambio confirmado, la interfaz invalida historial, pendientes y detalle y recupera la cuenta sin reiniciar filtros/página.

El cierre presenta el turno propio y todos los pendientes de su zona, incluidos heredados. Ningún pendiente está seleccionado inicialmente. Solo los IDs elegidos se finalizan, con la anotación fija del contrato; no se inventan descripciones no admitidas por la RPC. Un único cierre atómico guarda cambios y salida real. Turno vencido: salida sin finalizaciones; cierre administrativo: no se ofrece otro cierre. La salida real se muestra aunque ya no exista asignación vigente, y no se confunde con detección administrativa.

El formulario y los controles de acción se bloquean cuando no hay sesión vigente propia/permitida, cuando el registro está finalizado o durante un envío. PostgreSQL vuelve a comprobar todas las restricciones. Salir de Auth no cierra el turno. Ver [reporte del flujo](reporte-flujo-operativo.md).

## Reportes operativos — etapa 007

`/reportes` presenta seis indicadores y ocho gráficos con una única consulta consolidada de `resumen_registros`. La interfaz no descarga el historial para calcular estadísticas. La media de resolución conserva la regla SQL de incidencias finalizadas y distingue ausencia de promedio de cero.

Inicialmente muestra todo el historial autorizado. Los filtros por fechas, zona y categoría se aplican explícitamente; los accesos rápidos usan meses de calendario en Lima hasta hoy inclusive. Operador: zonas autorizadas por las reglas existentes; técnico/supervisor: todas las zonas o una seleccionada. Los nombres de responsables se resuelven con RLS, sin ampliar permisos.

Indicadores y gráficos se sustituyen como un conjunto al recibir la consulta vigente; cambiar el borrador no genera solicitudes. Las respuestas anteriores no se muestran al cambiar filtros aplicados o sesión. Se distinguen carga, ausencia de resultados y error con reintento. No cambia la consulta/paginación del historial. Ver [reporte 007](reporte-dashboard.md).

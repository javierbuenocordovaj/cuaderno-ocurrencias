# API del cuaderno

Endpoint de servidor reutilizado por la interfaz inicial de la etapa 004. El usuario informa que las migraciones ya están aplicadas y verificadas; esta tarea no volvió a ejecutarlas ni accedió a Supabase. Véase [el reporte de interfaz](reporte-interfaz-autenticacion.md).

## GET `/api/cuaderno/reportes` — etapa 007

Lectura consolidada para `/reportes`, con la misma autenticación, perfil activo, JWT, RLS y respuesta privada `no-store` que el resto de la API. No modifica el endpoint anterior `view=reports`.

| Parámetro opcional | Valores / alcance |
|---|---|
| `period` | `all` (predeterminado), `month`, `last3`, `last12`, `custom` |
| `from`, `to` | Fechas reales `YYYY-MM-DD`, límites inclusivos; solo con periodo personalizado. Se puede omitir uno de los extremos. Si hay fechas sin `period`, se interpreta `custom`. |
| `zone` | UUID; operador únicamente dentro de sus zonas autorizadas. Fuera de ese alcance: 403. |
| `category` | `actividad` o `incidencia`; omitido abarca ambas. |

Los parámetros desconocidos, repetidos, fechas invertidas y combinaciones de fechas explícitas con periodos rápidos devuelven 400. Un UUID de zona no habilitado para consulta global no aporta datos fuera de RLS.

Los periodos rápidos se resuelven en el servidor con `America/Lima`: `month` desde el día 1 del mes actual; `last3` desde el día 1 de dos meses atrás; `last12` desde el día 1 de once meses atrás. Todos terminan hoy inclusive. `all` no establece límites temporales. Ejemplo de lectura: `/api/cuaderno/reportes?period=last3&category=incidencia`.

El objeto `data` contiene:

- `metrics`: `total`, `actividades`, `incidencias`, `pendientes`, `finalizadas`, `resolucion_promedio_segundos`.
- `series`: arreglos `{key,label,value}` en `incidencias_mes`, `incidencias_zona`, `incidencias_tipo`, `incidencias_severidad`, `pendientes_zona`, `actividades_operador`, `actividades_tipo`. Estados se representan con los indicadores del mismo resumen.
- `zones`: `{id,name}` de las zonas autorizadas; `filters`: filtros efectivos (`period`, `from`, `to`, `zone`, `category`); `asOf`: instante de referencia del servidor para esta consulta, no fecha de modificación de los datos.

Una sola llamada a `resumen_registros(p_filtros)` calcula todos los indicadores y agrupaciones. No se descargan ocurrencias ni anotaciones. Para nombres, se reutilizan las zonas de autenticación y se hacen como máximo dos lecturas en lote: tipos y perfiles referenciados, con el mismo JWT/RLS. No se filtran catálogos históricos por estado activo. Cuando un nombre no está disponible se muestra una etiqueta explícita, nunca el UUID como nombre.

La media SQL incluye exclusivamente incidencias finalizadas: `null` significa que no existe promedio; cero es un promedio válido. Los meses se ordenan cronológicamente y los meses sin incidencias no generan fila. Un resumen vacío es una respuesta válida, no un fallo. Ver [reporte y comprobaciones manuales](reporte-dashboard.md).

## Autenticación

Enviar `Authorization: Bearer <access_token de Supabase Auth>` y `Content-Type: application/json`. El token nunca se incluye en URL, código, reporte ni comandos versionados. No se aceptan operador, zona, asignación o fechas en mutaciones: PostgreSQL los determina.

Respuestas JSON con `Cache-Control: no-store`: éxito `{ "data": ... }`; fallo `{ "error": "mensaje sanitizado" }`. Estados: 400 entrada inválida, 401 token ausente/inválido, 403 sin permiso, 409 duplicado/conflicto, 503 configuración/infraestructura. Los errores internos de SQL no se exponen.

## POST `/api/cuaderno`

| `action` | Campos adicionales | Resultado |
|---|---|---|
| `start` | Ninguno | `{sesion, pendientes}`; asignación automática |
| `register` | `session`, `type`, `location`, `description`, `reason`; opcionales `severity`, `reservoir`, `state` | ID del registro |
| `followup` | `session`, `record`, `description`; opcional `finalize` booleano | ID de anotación |
| `close` | `session`; opcional `finalize` arreglo de IDs únicos | Timestamp de salida |

`severity`: `baja`, `media`, `alta` solo en incidencias. `state`: `pendiente` (predeterminado) o `finalizada`. Identificadores UUID; ubicación 1–300 caracteres; descripción/motivo 1–4000. Solo `operador` activo puede usar POST; un perfil oculto por RLS se rechaza con 403. `start` libera automáticamente sesiones vencidas que bloquean operador/zona, sin alterar pendientes ni inventar salidas. `finalize` omitido en cierre envía `[]`, no finaliza por omisión; `null` o duplicados son errores.

Ejemplo conceptual de registro (sustituir los UUID por los devueltos por la demo):

```json
{
  "action": "register",
  "session": "UUID de sesión",
  "type": "41000000-0000-4000-8000-000000000006",
  "location": "Sector ficticio A",
  "description": "Fuga ficticia detectada durante la revisión",
  "reason": "Condición operativa ficticia",
  "severity": "media"
}
```

## GET `/api/cuaderno`

`view`: `notebook` por defecto, `records`, `pending`, `reports` o `current`.

- `current` no admite otros parámetros: devuelve sesión propia abierta, registros creados en ella, pendientes de zona y registros heredados actualizados durante esa sesión, incluso ya finalizados.
- `pending` fuerza estado pendiente.
- `reports` devuelve agregado completo y no acepta paginación.
- Los demás admiten `limit=1..500` (100 predeterminado) y `offset=0..1000000`.

Filtros: `from`/`to` (`YYYY-MM-DD`, inclusivos), `hourFrom`/`hourTo` (`HH:mm`, America/Lima), `zone`, `operator`, `shift`, `type` (UUID), `category` (`actividad|incidencia`), `state` (`pendiente|finalizada`), `severity` (`baja|media|alta`). El rango horario puede cruzar medianoche. Se rechazan parámetros desconocidos o repetidos. RLS vuelve a aplicar el límite de zona aunque se llame a PostgREST directamente.

Ejemplo sin credenciales:

```text
GET /api/cuaderno?view=reports&from=2026-01-01&to=2026-11-30&category=incidencia
GET /api/cuaderno?view=notebook&hourFrom=22:00&hourTo=06:00&limit=100
```

`estado_historico` conserva el estado registrado al crear/seguir/finalizar; `estado_actual` muestra el estado presente. El filtro `state` se aplica a `estado_actual`. Los cierres administrativos por vencimiento son eventos distintos de una salida real: la sesión mantiene `salida=null`. Los eventos de inicio/salida no tienen categoría, tipo, estado ni severidad y se excluyen al filtrar esos campos. No hay edición destructiva ni DELETE.

## Contexto de la interfaz

`GET /api/cuenta` requiere el mismo bearer validado por Auth y perfil activo. Devuelve nombre/rol/código, hora informativa del servidor de aplicación y, solo para el operador, asignación vigente, sesión más reciente visible y pendientes de su turno abierto. No devuelve tokens, contraseñas ni el cliente de Supabase. Es de solo lectura y sin caché; la identidad y las lecturas pasan por servidor y RLS. La validez final y la hora del ingreso siguen siendo responsabilidad de `iniciar_turno` en PostgreSQL.

## Consulta de historial — etapas 005 / 008.1.1

Nuevo `GET /api/cuaderno/consulta`, con el mismo bearer, validación de perfil activo y `Cache-Control: no-store`. No sustituye ni cambia el contrato anterior de `/api/cuaderno`.

- `mode=list` (predeterminado): `tab=history|pending`, `from`, `to`, `zone`, `category`, `type`, `state`, `operator`, `q` y `page` (entero desde 1). Devuelve `{data:{records,total,page,pageSize,catalogs}}`, 20 registros por página, fecha/ID descendentes. Fechas inclusivas según America/Lima. `pending` fuerza estado pendiente. Filtro de operador solo para técnico/supervisor; zona del operador validada también en servidor. Parámetros desconocidos/repetidos o valores inválidos se rechazan.
- `mode=detail&id=<UUID>`: devuelve `{data:{record,events}}`, información original y eventos cronológicos de la ocurrencia. No hay escritura. Registro inexistente o no visible: 403 indistinguible. Solo estos parámetros se aceptan en modo detalle.

Desde 008.1.1, el helper utiliza `consultar_historial_pagina(p_filtros jsonb, p_busqueda text, p_pagina integer)` y `consultar_historial_detalle(p_registro uuid)`. **Requieren aplicar primero la migración aditiva `20261203120000_optimizar_consultas.sql`**. Si falta, la API devuelve error sanitizado 503; no vuelve silenciosamente a descargar el historial completo. Las RPC anteriores se conservan sin cambios para otros consumidores.

La lista realiza búsqueda, conteo exacto, ajuste de página y `LIMIT 20/OFFSET` en una única sentencia SQL bajo snapshot de la RPC `STABLE`. Orden: `fecha_creacion DESC, id DESC`. Sin coincidencias: total 0, página 1 y registros vacíos. `q` sigue recortándose en la API y admite máximo 200 unidades UTF-16; PostgreSQL aplica NFD, elimina U+0300–U+036F y convierte a minúsculas. Busca la subcadena literal en ubicación + salto de línea + descripción con `strpos`, sin comodines para `%` o `_` ni SQL dinámico. `lower` depende de la collation del servidor: diferencias Unicode no españolas respecto a `toLocaleLowerCase("es")` se documentan en el [reporte](reporte-optimizacion-consultas.md). No se cuentan anotaciones como ocurrencias.

Los nombres y las opciones completas de tipos/operadores se resuelven dentro de la RPC con el mismo JWT/RLS; las zonas proceden de autenticación. No hay peticiones separadas de catálogos ni caché global privada. Los tipos y responsables históricos no se excluyen por inactividad. Las opciones de filtros no se restringen a la página solicitada. Identificadores solo se usan internamente en selección y detalle; no se muestran al usuario. El detalle filtra un solo registro y sus eventos, conserva el orden SQL `fecha_hora, evento, id` y mantiene `estado_historico` separado de `estado_actual`.

**Límite:** el conteo exacto y búsqueda no indexada aún recorren coincidencias dentro de PostgreSQL; solo las filas de la página cruzan hacia Next.js. El detalle completo puede crecer con sus propios eventos. No se añaden índices sin medir planes. La implementación no cambia diseño, autenticación, invalidación, dashboard ni operaciones. Compilación, aplicación SQL y comprobaciones reales quedan pendientes del usuario; ver [reporte, SQL manual y reversión](reporte-optimizacion-consultas.md).

## Flujo operativo de interfaz — etapa 006

Se reutilizan los POST existentes, sin cambiar parámetros ni reglas PostgreSQL:

- Alta: `{action:"register", session, type, location, description, reason, severity}`. Sin campos de autor/zona/fecha; se crea pendiente. El tipo determina categoría en base de datos. Ubicación 1–300, descripción/motivo 1–4000 caracteres tras recortar espacios; severidad requerida para incidencia y nula para actividad.
- Acción: `{action:"followup", session, record, description, finalize}`. `finalize=false` agrega una nota; `true` requiere solución/descripción y confirmación expresa en interfaz. El original no se sobrescribe y los finalizados no se modifican.
- Cierre: `{action:"close", session, finalize:[ids...]}`. Máximo 500 IDs únicos; selección vacía válida. **No hay parámetro de descripciones**: la función usa «Finalizada al cierre de turno» para seleccionados pendientes. No se encadenan operaciones antes del cierre; su transacción sigue siendo única. Los omitidos y ya finalizados conservan su estado. Cierre vencido solo con selección vacía; cierre administrativo impide un nuevo cierre normal.

`GET /api/cuaderno/catalogo` agrega únicamente lectura autenticada para operador, sin parámetros, devolviendo `{data:[{id,name,category}]}` de tipos `activo=true` y categoría actual. No se reutiliza el catálogo histórico para crear, porque este conserva también tipos inactivos. La RPC vuelve a validar catálogo y permisos al guardar.

La revisión de cierre usa `GET /api/cuaderno?view=current`: `{data:{sesion,registros}}`. Filtra pendientes de la zona en ese conjunto completo, no desde la página/filtros del historial. La salida procede del resultado de `cerrar_turno` y de la sesión persistida; nunca se calcula desde el navegador.

El proveedor de sesión bloquea envíos simultáneos accidentales en esta interfaz, valida el resultado, actualiza consultas/cuenta y no reintenta escrituras automáticamente. Si no llega confirmación, se indica revisar el historial antes de repetir. Si el guardado fue confirmado pero falla la consulta posterior, no se informa falsamente que el guardado falló. La API/RLS, no el bloqueo de interfaz, autorizan cada operación.

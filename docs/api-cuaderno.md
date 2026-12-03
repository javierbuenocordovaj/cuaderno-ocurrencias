# API del cuaderno 003.2

Endpoint de servidor reutilizado por la interfaz inicial de la etapa 004. El usuario informa que las migraciones ya están aplicadas y verificadas; esta tarea no volvió a ejecutarlas ni accedió a Supabase. Véase [el reporte de interfaz](reporte-interfaz-autenticacion.md).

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

# Diseño de la base de datos

Base relacional del **Cuaderno Digital de Ocurrencias**, Área de Distribución de Agua Potable. Prototipo académico, sin referencias empresariales, interfaces nuevas ni inicio de sesión.

**Estado:** scripts preparados, **no aplicados en Supabase**. La revisión está prevista para el sábado 5 de diciembre de 2026. No se dispone de PostgreSQL local ejecutable ni de un proyecto remoto autorizado para SQL.

## Ruta rápida

1. Leer [la guía de aplicación y demostración](./reporte-base-datos.md#13-pasos-para-el-estudiante).
2. Comprobar el destino con `supabase/demo/preflight.sql`.
3. Aplicar la migración una vez, luego `supabase/seed.sql`. No se ejecutó en esta tarea.
4. Crear cuatro usuarios en Auth y ejecutar `supabase/demo/configurar_cuentas.sql`.
5. Ejecutar `supabase/tests/reglas.sql` **solo en un proyecto de demostración**; termina con `ROLLBACK`.

## Decisiones y cambios al modelo

| Decisión | Motivo |
| --- | --- |
| Mantener exactamente diez tablas | Cada zona ya representa un cuaderno. No hay tabla de cuadernos, soluciones ni permisos temporales. |
| UUID como clave primaria | Compatible con Auth y con la futura API; sin secuencias expuestas. |
| Roles y estados como `text` con `CHECK` | Catálogos pequeños y cerrados, sin tipos enum adicionales. |
| `anotaciones.zona_id` añadido | Permite dos FK compuestas que atan ocurrencia, zona, asignación y autor. No puede elegirse desde la API. |
| `relevos_turno.fecha_corte` añadido | Corte tomado en el servidor después del bloqueo de zona. |
| `relevos_turno.contenido` JSONB añadido | Copia íntegra e inmutable de las ocurrencias, anotaciones y confirmaciones entregadas. La fecha por sí sola NO congela un registro mutable. |
| FK compuestas y `ON DELETE RESTRICT` | Impiden reservorios de otra zona, autores ajenos a la asignación y desaparición de historial por cascadas. |
| Escrituras solo mediante seis RPC | Un único camino controla responsables, fechas, estados y concurrencia; no hacen falta triggers ni políticas de escritura duplicadas. |
| Anotaciones inmutables | Una corrección se registra mediante otra anotación. No se editan la descripción inicial ni notas previas. |
| Configuración manual por administrador | No hay pantallas administrativas; nadie puede autoprovisionarse rol o asignación. |

La aplicación no tiene CRUD directo: registrar y actualizar una ocurrencia significa crearla, añadir seguimiento, registrar solución y confirmar cierre. No se autoriza reabrir, retirar soluciones, cambiar roles retrospectivamente ni alterar historial desde la aplicación.

## Diagrama entidad-relación

```mermaid
erDiagram
  AUTH_USERS ||--o| PERFILES : identifica
  PERFILES ||--o{ ASIGNACIONES_TURNO : operador
  ZONAS ||--o{ RESERVORIOS : contiene
  ZONAS ||--o{ ASIGNACIONES_TURNO : programa
  TURNOS ||--o{ ASIGNACIONES_TURNO : referencia
  ZONAS ||--o{ OCURRENCIAS : cuaderno
  RESERVORIOS o|--o{ OCURRENCIAS : opcional
  TIPOS_OCURRENCIA ||--o{ OCURRENCIAS : clasifica
  ASIGNACIONES_TURNO ||--o{ OCURRENCIAS : registra
  PERFILES ||--o{ OCURRENCIAS : crea
  OCURRENCIAS ||--o{ ANOTACIONES : historial
  ASIGNACIONES_TURNO ||--o{ ANOTACIONES : respalda
  PERFILES ||--o{ ANOTACIONES : escribe
  OCURRENCIAS ||--o{ CONFIRMACIONES_CIERRE : recibe
  PERFILES ||--o{ CONFIRMACIONES_CIERRE : confirma
  ZONAS ||--o{ RELEVOS_TURNO : conserva
  ASIGNACIONES_TURNO ||--o| RELEVOS_TURNO : saliente
  ASIGNACIONES_TURNO ||--o| RELEVOS_TURNO : entrante
```

`AUTH_USERS` es una tabla administrada por Supabase, no una undécima tabla propia. Las relaciones con zona también se validan mediante claves compuestas, aunque el diagrama no repita sus columnas.

## Diccionario resumido

Todas las PK propias son `id uuid`; se generan con `gen_random_uuid()`, excepto `perfiles.id`, que debe existir en `auth.users`. `NOT NULL` es la regla salvo los campos marcados **opcional**.

| Tabla | Campos y tipos | Finalidad / restricciones |
| --- | --- | --- |
| `perfiles` | `id uuid FK`, `nombre_completo text`, `rol text`, `activo boolean=true` | Identidad y rol vigente. Rol: operador, tecnico o supervisor. Nombre de 1–150 caracteres. |
| `zonas` | `id uuid`, `nombre text UNIQUE`, `descripcion text=''`, `activo boolean=true` | Tres cuadernos de demostración; nombre de 1–100 caracteres. |
| `reservorios` | `id uuid`, `zona_id uuid FK`, `nombre text`, `activo boolean=true` | Nombre único por zona. `UNIQUE(id,zona_id)` respalda FK compuesta. |
| `turnos` | `id uuid`, `nombre text UNIQUE`, `hora_inicio time`, `hora_fin time` | Plantillas horarias diferentes de las asignaciones efectivas. Horas distintas. |
| `asignaciones_turno` | `id uuid`, `operador_id uuid FK`, `zona_id uuid FK`, `turno_id uuid FK`, `inicio timestamptz`, `fin timestamptz` | `fin>inicio`; combinación operador/zona/turno/inicio única. Claves compuestas de identidad, zona y operador. |
| `tipos_ocurrencia` | `id uuid`, `nombre text UNIQUE`, `descripcion text=''`, `activo boolean=true` | Seis clasificaciones ficticias. |
| `ocurrencias` | `id uuid`, `zona_id uuid FK`, `reservorio_id uuid FK` **opcional**, `tipo_id uuid FK`, `asignacion_id uuid FK`, `creado_por uuid FK`, `ubicacion text`, `descripcion text`, `estado text='pendiente'`, `fecha_creacion timestamptz`, `fecha_solucion timestamptz` **opcional**, `fecha_cierre timestamptz` **opcional** | Ubicación 1–300, descripción 1–4000 caracteres. Fechas coherentes con estado y ordenadas. Autor original inmutable. |
| `anotaciones` | `id uuid`, `ocurrencia_id uuid FK`, `zona_id uuid FK`, `usuario_id uuid FK`, `asignacion_id uuid FK`, `descripcion text`, `estado_resultante text`, `fecha_hora timestamptz` | Texto 1–4000. Estados resultantes: en_atencion o solucionada_por_confirmar. Historial append-only. |
| `confirmaciones_cierre` | `id uuid`, `ocurrencia_id uuid FK`, `usuario_id uuid FK`, `rol_confirmante text`, `fecha_hora timestamptz` | `UNIQUE(ocurrencia_id,rol_confirmante)`; rol técnico o supervisor capturado al confirmar. |
| `relevos_turno` | `id uuid`, `zona_id uuid FK`, `asignacion_saliente_id uuid FK UNIQUE`, `asignacion_entrante_id uuid FK UNIQUE`, `fecha_entrega timestamptz`, `fecha_corte timestamptz`, `fecha_recepcion timestamptz` **opcional**, `observaciones text=''`, `contenido jsonb` | Una entrega y una recepción por asignación; corte igual a entrega; recepción posterior; observaciones hasta 4000 caracteres; contenido array. |

## Integridad y horarios

- Un reservorio es opcional; si existe debe pertenecer a la zona y estar activo al registrar.
- El usuario de la asignación debe coincidir con `auth.uid()` y ser operador activo. No se acepta un autor como parámetro.
- Se exige `inicio <= clock_timestamp() < fin`. Al terminar el intervalo la asignación ya no permite escribir. La consulta sigue disponible para perfiles activos.
- Las asignaciones pueden superponerse; no se deduce el turno a partir del reloj. Una misma zona puede tener dos operadores durante el solapamiento.
- Mañana: 04:30–13:00; tarde: 13:00–21:30; noche: 21:30–06:00 **del día siguiente**. Noche y mañana se superponen 04:30–06:00.
- Para un relevo: debe elegirse la **primera asignación por inicio posterior al inicio saliente en esa zona**, sin saltar asignaciones intermedias. Si varias comienzan a la misma hora candidata, se rechaza la ambigüedad; no se desempata por UUID. Además: misma zona, operadores y turnos distintos; el entrante comienza después del inicio saliente, termina después de su fin y empieza antes o exactamente al terminar el saliente. No se aceptan huecos temporales. Se admite solapamiento.
- La entrega requiere asignación saliente vigente; la recepción, asignación entrante vigente. En un relevo mañana/tarde el saliente entrega **antes** de las 13:00 y el entrante recibe desde las 13:00. No se exige entrega y recepción simultáneas.
- Se usa `timestamptz` para instantes. Presentación: `fecha AT TIME ZONE 'America/Lima'`. Las horas de `turnos` son etiquetas locales, no eventos.
- Las cuentas y asignaciones se administran en entorno confiable; las FK no pueden comprobar el rol actual de otra tabla. Las RPC sí lo verifican en cada operación. Cambios administrativos no deben reescribir hechos históricos.

## Estados y atomicidad

```mermaid
stateDiagram-v2
  [*] --> pendiente: registrar_ocurrencia
  pendiente --> en_atencion: registrar_anotacion
  en_atencion --> en_atencion: registrar_anotacion
  pendiente --> solucionada_por_confirmar: registrar_solucion
  en_atencion --> solucionada_por_confirmar: registrar_solucion
  solucionada_por_confirmar --> solucionada_por_confirmar: primera confirmación
  solucionada_por_confirmar --> cerrada: segundo rol
```

Cada RPC es una transacción de PostgreSQL. Una validación fallida revierte todos sus efectos. No hay RPC para asignar directamente estado, autor, fecha o rol confirmante.

**Orden de bloqueo:** primero la fila de la zona (`FOR UPDATE`), después la ocurrencia o el relevo. Los intentos con asignaciones de otra zona se rechazan antes de tomar un segundo bloqueo de zona. Esta serialización por cuaderno es intencionalmente sencilla para el prototipo; sacrifica paralelismo de escritura dentro de una zona a cambio de un corte consistente.

Las escrituras exigen aislamiento **READ COMMITTED** (predeterminado en PostgreSQL/PostgREST). Con snapshots antiguos no basta bloquear para ver una confirmación recién confirmada: las RPC rechazan otros aislamientos en lugar de cerrar con información obsoleta. Las lecturas normales no toman estos bloqueos.

La primera confirmación no cierra. La segunda, de un rol diferente, inserta su constancia y fija `estado='cerrada'` y `fecha_cierre` en la misma transacción. Una repetición antes del cierre produce `23505`; después del cierre produce `22023` sin agregar filas. Ambos órdenes son válidos.

## RLS y permisos

| Actor | Lectura | Escritura |
| --- | --- | --- |
| `anon` | Ninguna tabla propia | Ninguna RPC ni tabla |
| Autenticado sin perfil activo | Ningún registro propio | Rechazado por las RPC |
| Operador activo | Catálogos e historial de todas las zonas; directorio de perfiles; sus asignaciones y las no finalizadas de sus zonas actualmente asignadas | Crear ocurrencia, anotación y solución con su asignación vigente; entregar/recibir su relevo |
| Técnico / supervisor activos | Catálogos e historial de todas las zonas; directorio de perfiles; todas las asignaciones | Únicamente su confirmación de recepción de solución |
| Administrador de base de datos | Fuera de la frontera de la aplicación | Configuración manual confiable; no trasladar sus credenciales al navegador |

Se activa RLS en las diez tablas. Solo hay políticas `SELECT` para `authenticated`; se revoca toda escritura directa, incluso `TRUNCATE`. El directorio permite leer `id`, `nombre_completo`, `rol` y `activo` de todos los perfiles, incluidos responsables ya inactivos para conservar la identificación histórica; nunca contraseñas, correos de Auth ni secretos. Es una lectura deliberadamente sencilla para el prototipo, no un permiso de modificación. Los perfiles no permiten autofijar rol, actividad ni nombre. No se usa el rol de los metadatos modificables del usuario: se lee `perfiles`.

Las RPC son `SECURITY DEFINER`, con `search_path=''` y nombres de tablas calificados. Sus permisos de ejecución se revocan a `PUBLIC`, `anon` y `authenticated`, y se conceden de nuevo solo a `authenticated`. Dentro se comprueba `auth.uid()`, perfil activo, rol, zona y vigencia. Los auxiliares quedan en `cuaderno_privado`, que **no debe añadirse a los esquemas expuestos por la API**; `rol_actual()` y `zonas_operador_vigentes()` son ejecutables por autenticados para evaluar RLS. Este último solo devuelve las zonas actuales de `auth.uid()` y evita consultar recursivamente `asignaciones_turno` desde su propia política. Los dos auxiliares de escritura no son ejecutables por la aplicación.

La protección cubre usuarios de la aplicación, no al propietario de las tablas ni a una cuenta administrativa que omita RLS. No se almacenan contraseñas ni se modifica Auth.

## Funciones PostgreSQL

| Función | Argumentos | Resultado / efecto |
| --- | --- | --- |
| `registrar_ocurrencia` | asignación, tipo, ubicación, descripción, reservorio opcional | UUID; estado pendiente, autor y fecha del servidor |
| `registrar_anotacion` | ocurrencia, asignación, descripción | UUID de nota; inicia o mantiene en_atencion |
| `registrar_solucion` | ocurrencia, asignación, descripción | UUID de nota de solución; fija fecha_solucion y espera confirmaciones |
| `confirmar_cierre` | ocurrencia | Estado; rol se obtiene del perfil, nunca del parámetro |
| `entregar_relevo` | asignación saliente, entrante, observaciones opcionales | UUID; captura todas las ocurrencias de la zona y sus notas/confirmaciones en JSON |
| `recibir_relevo` | relevo | Instante de recepción; confirma globalmente sin alterar la copia |
| `cuaderno_privado.rol_actual` | ninguno | Rol activo o NULL para RLS y validaciones |
| `cuaderno_privado.zonas_operador_vigentes` | ninguno | Zonas activas con asignación propia vigente; auxiliar de lectura RLS sin recursión |
| `cuaderno_privado.exigir_asignacion` | asignación | Bloquea zona, valida actor y vigencia; devuelve zona |
| `cuaderno_privado.bloquear_ocurrencia` | ocurrencia | Bloquea zona y ocurrencia; devuelve fila a la RPC |

La copia JSON es una excepción deliberada a la normalización: es un documento histórico, no una segunda fuente de datos actuales. Crecerá con el historial de la zona; paginar o archivar queda fuera del prototipo. Administradores deben conservar también catálogos y asignaciones, no reutilizar sus identificadores.

## Índices y reportes básicos

Las PK y `UNIQUE` crean índices automáticamente. Los índices adicionales cubren FK, búsquedas de asignación por operador/intervalo, listado por zona/estado/fecha, historial de notas y relevos. No se crea un índice por cada columna ni índices JSON innecesarios.

Consultas orientativas, ejecutadas como usuario autenticado para respetar RLS (no hay pantallas todavía):

```sql
-- Dashboard por zona y estado.
select zona_id, estado, count(*) as total
from public.ocurrencias group by zona_id, estado order by zona_id, estado;

-- Reporte con límites locales explícitos; usar intervalo semiabierto.
select id, zona_id, estado, fecha_creacion at time zone 'America/Lima' as fecha_local
from public.ocurrencias
where fecha_creacion >= timestamptz '2026-12-05 00:00:00-05'
  and fecha_creacion < timestamptz '2026-12-06 00:00:00-05'
order by fecha_creacion, id;
```

## Demostración breve

[Guía de cinco minutos y orden exacto de SQL Editor](./demostracion-cinco-minutos.md). Las dos asignaciones ficticias se solapan; sus fechas completas mandan sobre las etiquetas Mañana/Tarde del catálogo. La demo no cambia validaciones, roles ni RPC.

## Verificación y límites

- `tests/database.test.mjs`: comprueba estructura textual, presencia de RLS y revocaciones. **No analiza ni ejecuta PostgreSQL** y no demuestra seguridad.
- `supabase/tests/reglas.sql`: prueba funcional transaccional con roles reales de PostgreSQL y cuentas de Auth ya creadas. Pendiente de ejecución.
- [Pruebas concurrentes](./pruebas-base-datos.md): dos sesiones, bloqueos, unicidad y corte inmutable. Pendientes de ejecución.
- Sin acceso SQL autorizado no se puede afirmar que el esquema compile, que esté aplicado ni que las políticas funcionen en el proyecto real.

## Fuentes

- [Supabase: RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase: funciones y permisos](https://supabase.com/docs/guides/database/functions)
- [PostgreSQL: bloqueos explícitos](https://www.postgresql.org/docs/current/explicit-locking.html)
- [PostgreSQL: aislamiento](https://www.postgresql.org/docs/current/transaction-iso.html)

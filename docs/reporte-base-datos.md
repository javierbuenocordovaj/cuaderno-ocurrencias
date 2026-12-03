# Reporte de implementación de base de datos

**Cuaderno Digital de Ocurrencias — Área de Distribución de Agua Potable.**

**Estado real: scripts preparados; migración NO aplicada en Supabase.** No hay acceso SQL autorizado con proyecto de destino identificado. No se inspeccionaron credenciales ni se modificó configuración remota. Presentación de fechas: `America/Lima`.

## 1. Resumen

Se preparó una base de diez tablas, seis operaciones públicas controladas y cuatro auxiliares privados. Incluye integridad relacional, RLS, seguimiento, solución, doble confirmación y relevo con copia histórica. No se implementaron pantallas, login, nuevas dependencias, commits ni push.

## 2. Tablas definitivas

| Tabla | Finalidad |
| --- | --- |
| perfiles | Relaciona Auth con nombre, rol y actividad |
| zonas | Un cuaderno por zona |
| reservorios | Reservorios pertenecientes a una zona |
| turnos | Horarios de referencia |
| asignaciones_turno | Operador, zona y turno en un intervalo completo |
| tipos_ocurrencia | Catálogo de seis tipos |
| ocurrencias | Hecho, responsable original, estado y fechas |
| anotaciones | Seguimiento y solución, sin sobrescribir historial |
| confirmaciones_cierre | Recepción de solución por técnico y supervisor |
| relevos_turno | Entrega, corte, contenido conservado y recepción global |

Tipos, campos, claves y restricciones: [diccionario del diseño](./diseno-base-datos.md#diccionario-resumido).

## 3. Diagrama entidad-relación

```mermaid
erDiagram
  PERFILES ||--o{ ASIGNACIONES_TURNO : trabaja
  ZONAS ||--o{ ASIGNACIONES_TURNO : asigna
  TURNOS ||--o{ ASIGNACIONES_TURNO : define
  ZONAS ||--o{ RESERVORIOS : contiene
  ZONAS ||--o{ OCURRENCIAS : cuaderno
  RESERVORIOS o|--o{ OCURRENCIAS : opcional
  TIPOS_OCURRENCIA ||--o{ OCURRENCIAS : clasifica
  ASIGNACIONES_TURNO ||--o{ OCURRENCIAS : registra
  PERFILES ||--o{ OCURRENCIAS : crea
  OCURRENCIAS ||--o{ ANOTACIONES : seguimiento
  PERFILES ||--o{ ANOTACIONES : escribe
  ASIGNACIONES_TURNO ||--o{ ANOTACIONES : respalda
  OCURRENCIAS ||--o{ CONFIRMACIONES_CIERRE : doble_recepcion
  PERFILES ||--o{ CONFIRMACIONES_CIERRE : confirma
  ZONAS ||--o{ RELEVOS_TURNO : conserva
  ASIGNACIONES_TURNO ||--o| RELEVOS_TURNO : saliente
  ASIGNACIONES_TURNO ||--o| RELEVOS_TURNO : entrante
```

`perfiles.id` referencia además `auth.users.id`, administrado por Supabase.

## 4. Cambios al modelo propuesto

Se añadieron `anotaciones.zona_id` para integridad compuesta, y `relevos_turno.fecha_corte` / `contenido` para conservar la entrega. No se añadieron tablas permanentes. Las actualizaciones son operaciones de negocio, no edición directa de registros históricos. Se centralizaron las escrituras en RPC sin triggers adicionales.

## 5. Archivos

- `supabase/migrations/20261201090000_cuaderno_ocurrencias.sql`: esquema, índices, RLS, permisos y funciones.
- `supabase/seed.sql`: configuración ficticia.
- `supabase/demo/preflight.sql`: inventario previo, solo lectura.
- `supabase/demo/configurar_cuentas.sql`: perfiles y asignaciones solapadas de usuarios creados en Auth.
- `supabase/demo/recorrido_cinco_minutos.sql`: recorrido opcional completo con cuatro identidades simuladas como `authenticated` en SQL Editor.
- `docs/demostracion-cinco-minutos.md`: ajustes finales, guion, resultados actuales y orden exacto de ejecución.
- `supabase/tests/reglas.sql`: aserciones funcionales secuenciales con `ROLLBACK`.
- `tests/database.test.mjs`: comprobaciones textuales locales, no prueba SQL.
- `docs/diseno-base-datos.md`: decisiones, diagrama y diccionario.
- `docs/pruebas-base-datos.md`: ejecución y escenarios concurrentes.
- `docs/reporte-base-datos.md`: este reporte y guía del estudiante.
- `README.md`: ruta de configuración y alcance actualizados.
- `package.json`: `npm test` incluye las pruebas nuevas y conserva las anteriores.
- `odd/tasks/base-datos.md`: requisitos originales y evidencia de avance; sin commits.

No se modifican componentes, rutas API ni clientes Supabase.

## 6. Políticas RLS

Las diez tablas tienen RLS. Un perfil activo puede consultar el historial de todas las zonas. Los usuarios autenticados con perfil activo leen el directorio de perfiles para identificar responsables, incluso históricos inactivos. El operador ve sus propias asignaciones y las no finalizadas de sus zonas actualmente asignadas; técnico y supervisor ven todas. El auxiliar de zonas evita recursión RLS. Ninguna de estas ampliaciones concede escritura. `anon` no tiene acceso. Una identidad sin perfil activo no obtiene filas.

Se revoca escritura directa: no se pueden alterar roles, autores, fechas, estados ni borrar historial. Las seis RPC vuelven a verificar identidad y permisos; **RLS no reemplaza esa validación**, porque las funciones privilegiadas ejecutan como propietario.

## 7. Funciones PostgreSQL

- `registrar_ocurrencia`: valida operador, intervalo, zona, tipo y reservorio; genera actor/fecha.
- `registrar_anotacion`: conserva una nota y cambia o mantiene `en_atencion`.
- `registrar_solucion`: conserva la nota de solución y pasa a `solucionada_por_confirmar`.
- `confirmar_cierre`: obtiene rol del perfil, inserta una recepción y cierra solo con ambos roles.
- `entregar_relevo`: conserva copia JSON de lo entregado y su fecha de corte.
- `recibir_relevo`: el operador entrante confirma globalmente una sola vez.

Cuatro auxiliares privados consultan el rol, resuelven zonas actuales sin recursión RLS, validan la asignación y ordenan bloqueos. `search_path=''`, nombres calificados, `auth.uid()` y permisos EXECUTE limitados reducen la superficie de ataque. Los cambios se serializan por zona y usan `READ COMMITTED`; no se acepta un aislamiento con snapshots obsoletos.

## 8. Estado de la migración en Supabase

**NO aplicada.** No existe Supabase CLI en el ambiente comprobado ni vínculo local de proyecto; tampoco PostgreSQL local ejecutable y Docker no tiene daemon disponible. Una clave publicable de la aplicación no autoriza migraciones. No se solicitaron claves administrativas ni se intentó usar sesiones remotas existentes.

La aplicación se hará manualmente en SQL Editor siguiendo el punto 13. Antes deben verificarse el proyecto, su inventario y la ausencia de colisiones. No se sustituyen tablas existentes.

## 9. Datos de demostración

Tres zonas ficticias (Norte, Centro y Sur), seis reservorios, tres turnos y los seis tipos solicitados. `seed.sql` usa UUID estables y `ON CONFLICT(id) DO NOTHING`: repetir no reescribe configuración previa; revisar cualquier divergencia manualmente.

Cuatro cuentas: `operador.manana@example.com`, `operador.tarde@example.com`, `tecnico@example.com`, `supervisor@example.com`. Los correos son ficticios. Las contraseñas se eligen en Auth, nunca en SQL ni documentación. El script de cuentas busca usuarios existentes y falla si falta alguno o su perfil es incompatible.

El ancla predeterminada es `2026-12-05 10:00:00-05`, configurable en `v_inicio_demo` en ambos scripts de demostración. Los operadores comparten Zona Norte con asignaciones ficticias solapadas: 09:50–10:20 y 09:55–10:30. Los turnos del catálogo conservan sus horarios normales; las fechas efectivas explícitas permiten completar el recorrido en cinco minutos sin omitir seguridad. Cambiar el ancla crea nuevas asignaciones, no reescribe las anteriores. Ver [guía exacta](./demostracion-cinco-minutos.md).

## 10. Resultados reales de pruebas

Los resultados de esta tabla corresponden a la preparación inicial. Para los ajustes finales RLS/relevo/demo consultar [la verificación actual](./demostracion-cinco-minutos.md#5-resultados-reales-de-las-verificaciones).

| Verificación | Resultado observado |
| --- | --- |
| `node --test tests/database.test.mjs` | 3/3 comprobaciones estructurales correctas, después de observar RED inicial |
| `npm test` | 10/10 pruebas correctas: 7 existentes y 3 estructurales nuevas |
| `npm run lint` | Correcto, código de salida 0 |
| `npm run typecheck` | Correcto, código de salida 0 |
| `npm run build` | Falló: Turbopack no pudo abrir un puerto interno (`Operation not permitted`, error 1) |
| Reintento de build con ejecución ampliada | Mismo fallo de permisos; no se cambió el código para ocultarlo |
| `git diff --check` | Correcto |
| Revisión independiente | Sin defectos concretos detectados en inspección y sondeos estructurales; no prueba ejecución SQL |
| Servidor local para `/` y `/api/health` | `npm run dev -- --hostname 127.0.0.1 --port 3100` falló con `listen EPERM`; no se pudieron comprobar por HTTP |
| Identidad de página y handler health con mocks | Correctos en las 7 pruebas existentes; NO es una comprobación HTTP real |
| SQL, RLS y concurrencia reales | Pendientes: sin PostgreSQL disponible ni destino SQL autorizado |

La compilación se ejecutó con `NEXT_PUBLIC_SUPABASE_URL=` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=` solo para ese proceso, evitando usar credenciales ambientales en una eventual comprobación HTTP. No se modificó `.env.local`. No se realizó ningún contacto remoto. Ambiente observado: Node.js 22.22.3, npm 10.9.8. No se afirma que la compilación ni el SQL hayan pasado.

Risk: item 1 (esquema persistido), item 2 (permisos y RLS), item 4 (confirmaciones y relevo concurrentes). La revisión independiente no encontró defectos concretos, pero deja explícita la falta de ejecución PostgreSQL. RDD estaba desactivado globalmente y no se inició ni reactivó.

## 11. Errores encontrados y soluciones

- La fecha de corte sola no inmoviliza información mutable: se añadió una copia JSON protegida de lo entregado.
- Bloquear filas no refresca snapshots antiguos: se exige `READ COMMITTED` y se fija el orden zona → ocurrencia/relevo.
- Las tres comprobaciones estructurales fallaron inicialmente porque no había migración ni semilla: RED observado, no un fallo PostgreSQL.
- Compilación: dos intentos fallaron al abrir un puerto interno por restricciones del ambiente. Queda pendiente ejecutarla en la terminal local del estudiante; no se atribuye a un fallo del SQL.
- Engram no pudo resolver identidad del repositorio: el registro local conserva requisitos y evidencia; espejo pendiente. No se alteró Git ni configuración para eludirlo.

## 12. Tareas pendientes

1. Aplicar y probar en un proyecto Supabase de demostración verificado.
2. Ejecutar pruebas secuenciales, concurrentes y límites horarios, registrando resultados reales.
3. Repetir build e inspección HTTP desde un ambiente que permita abrir puertos locales.
4. Crear cuentas y asignaciones con la fecha/hora de la revisión y sustentación.
5. Implementar login e interfaces solo en una tarea posterior expresamente autorizada.

## 13. Pasos para el estudiante

### Verificar y aplicar sin operaciones destructivas

1. Abrir Supabase Dashboard y seleccionar el proyecto **de demostración** correcto. Comprobar nombre, organización y referencia del proyecto; no basta que exista `.env.local`. No compartir credenciales.
2. Abrir SQL Editor como administrador del proyecto. Copiar `supabase/demo/preflight.sql`, ejecutar y conservar el inventario. Revisar las tablas existentes, funciones con los seis nombres propuestos, políticas y esquema `cuaderno_privado`.
3. Si existe cualquiera de las diez tablas propuestas, el esquema privado o alguna función con esos nombres, **detenerse y comparar**: no borrar, renombrar ni sustituir objetos para forzar la aplicación. La migración usa `CREATE`, no `CREATE OR REPLACE` ni `DROP`; una colisión aborta su transacción.
4. Si el inventario es compatible, abrir un nuevo bloque SQL y pegar **completo** `supabase/migrations/20261201090000_cuaderno_ocurrencias.sql`. Ejecutar una vez. Un error revierte la transacción; no continuar con fragmentos sueltos. Si la sesión sigue abortada ejecutar `ROLLBACK;`.
5. Conservar el nombre de migración, fecha y resultado en el registro de trabajo. SQL Editor no registra automáticamente este archivo en el historial de migraciones de Supabase CLI. No usar después `db push` sin reconciliar ese historial de manera autorizada.
6. Ejecutar `supabase/seed.sql` completo. Comprobar los registros: tres zonas, seis reservorios, tres turnos, seis tipos. No repetir la migración para cargar datos.
7. Verificar RLS y que `cuaderno_privado` no está en los esquemas expuestos de Data API. No desactivar RLS para probar.

Consulta de comprobación:

```sql
select c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('perfiles','zonas','reservorios','turnos',
  'asignaciones_turno','tipos_ocurrencia','ocurrencias','anotaciones','confirmaciones_cierre','relevos_turno');
```

Debe devolver diez filas, todas con `relrowsecurity=true`.

### Crear las cuentas sin insertar usuarios por SQL

8. En **Authentication → Users → Add user / Create new user**, crear las cuatro cuentas ficticias del punto 9, una por una. Elegir una contraseña de demostración en el Dashboard, sin copiarla al repositorio. Si la instancia permite confirmación administrativa de correo, usarla solo para estas cuentas ficticias: los dominios `example.com` no reciben correos de demostración. No desactivar controles globales de Auth ni usar invitación por correo para esas direcciones.
9. Seguir [la guía actualizada](./demostracion-cinco-minutos.md): cambiar `v_inicio_demo` a la misma fecha/hora completa en los dos scripts de demostración. Ejecutar `configurar_cuentas.sql` completo antes de la sesión. El script resuelve usuarios existentes, conserva asignaciones históricas y detecta programación intermedia o ambigua.
10. En los cinco minutos a partir del ancla ejecutar completo `supabase/demo/recorrido_cinco_minutos.sql`, únicamente en el entorno ficticio verificado. Ambos operadores están vigentes durante la sesión. El recorrido simula identidades desde SQL Editor como administrador, pero todas las escrituras operativas se ejecutan bajo `authenticated` y las RPC normales. No es un inicio de sesión ni una excepción de seguridad.

### Probar y preparar la sustentación

11. Ejecutar `supabase/tests/reglas.sql` completo en ese entorno; su `ROLLBACK` elimina únicamente los efectos no confirmados de la prueba. No crea usuarios Auth. Para concurrencia seguir [la guía de dos conexiones](./pruebas-base-datos.md).
12. En terminal local ejecutar `npm test`, `npm run lint`, `npm run typecheck` y `npm run build`. Iniciar con `npm start`, comprobar `/` y `/api/health`. El healthcheck solo verifica Auth, **no la migración ni RLS**.
13. Conservar resultados reales y explicar qué quedó pendiente. Leer el diseño y los conceptos del punto siguiente antes de presentar. No avanzar a interfaces con esta tarea.

## 14. Conceptos para la sustentación

- **PK:** identifica una fila. **FK:** exige una relación válida; una FK compuesta verifica también la zona y el responsable.
- **Normalización:** evita duplicación de hechos actuales. El JSON de relevo es una copia histórica deliberada, no otro catálogo.
- **RLS:** decide qué filas puede consultar cada identidad. Los permisos SQL determinan además qué operaciones puede intentar.
- **RPC y SECURITY DEFINER:** encapsulan una operación con permisos controlados; deben validar al usuario aunque la tabla tenga RLS.
- **Transacción:** todo se confirma junto o se revierte. Solución, nota y estado no pueden quedar a medias.
- **Concurrencia:** los bloqueos ordenan operaciones simultáneas; la restricción única evita dos confirmaciones del mismo rol.
- **Doble confirmación:** dos roles distintos, no dos clics ni dos personas del mismo rol.
- **Instante e intervalo:** `timestamptz` representa un instante; `America/Lima` determina su presentación. El turno de referencia no reemplaza una asignación con fechas.
- **Corte y copia inmutable:** permiten demostrar exactamente qué recibió el siguiente operador aunque luego avance la atención.
- **Lean:** diez tablas, seis operaciones públicas y cero dependencias nuevas; seguridad en la base sin construir pantallas antes de tiempo.

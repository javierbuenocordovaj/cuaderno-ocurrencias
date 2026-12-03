# Interfaz inicial, autenticación e inicio de turno — 004

> Antecedente de su etapa. El registro, seguimiento y cierre implementados posteriormente se documentan en [el reporte 006](reporte-flujo-operativo.md); los resultados originales de validación se conservan aquí.

**Implementado en archivos locales; sin cambios en PostgreSQL, datos, dependencias, commit ni push.** Se conserva la API y las 34 pruebas anteriores. El estado de Supabase y los conteos históricos fueron informados por el usuario, no revalidados remotamente en esta tarea.

## 1. Funcionalidades implementadas

- Login por correo/contraseña con Supabase Auth, renovación y persistencia de sesión; cierre local de sesión. Mensajes visibles en español, sin contraseñas preconfiguradas ni credenciales en documentos.
- Recuperación de perfil activo (nombre, rol y código), programación vigente y sesión operativa al ingresar o recargar. Identidad verificada por `getUser` en servidor; no se confía en el perfil de localStorage.
- Navegación compartida azul/blanco/gris, encabezado del usuario, iconos consistentes, tarjetas y tabla de pendientes; adaptación a portátil y móvil, sin animaciones ni recursos externos.
- Operador: zona/turno/fecha/hora, estados de programación e inicio real mediante `POST /api/cuaderno` → `iniciar_turno`. Pendientes obtenidos desde la consulta real. Sin asignación, asignación ambigua o turno ya usado no se ofrece iniciar.
- Técnico/supervisor: acceso de consulta sin turno; menú sin registro operativo. El enlace directo a nuevo registro muestra acceso no autorizado. Servidor y RLS mantienen las restricciones de escritura.
- Reportes, formulario de registro, historial/filtros completos y cierre de turno están claramente pendientes; no hay métricas de muestra ni éxitos simulados. El cierre se muestra inhabilitado y explicado.

**Decisión simple:** se reutiliza el SDK instalado con almacenamiento de sesión del navegador, no se añade SSR/cookies ni otra dependencia. El guard cliente oculta el contenido y redirige al login; los datos y acciones requieren autenticación/rol en API y RLS. El HTML público de las rutas privadas solo incluye el estado de verificación, nunca datos del usuario. La sesión persistente es accesible al JavaScript de la aplicación (modelo habitual del SDK); no almacenar contraseñas ni introducir HTML no confiable. En un equipo compartido, cerrar sesión al terminar. Cerrar sesión NO cierra el turno operativo.

## 2. Archivos creados y modificados

- `components/auth/`: proveedor de sesión y pantalla de login.
- `components/layout/workspace.tsx`, `components/ui/`: navegación, iconos y estados pendientes reutilizables.
- `components/cuaderno/`: resumen de turno y lista de pendientes.
- `lib/auth/`: tipos, presentación temporal y lectura de contexto.
- `app/api/cuenta/route.ts`: nuevo endpoint autenticado de solo lectura.
- `app/(privado)/`: layout y rutas de módulos; `app/login/page.tsx`.
- Modificados: `app/page.tsx`, `app/layout.tsx`, `app/globals.css`, `lib/supabase/client.ts`, comentario de `lib/supabase/config.ts`, `lib/cuaderno/auth.ts` (reutilización de perfil/cliente), README y documentos de modelo/API.
- `tests/interface.test.mjs`: cuatro smoke tests deterministas (incluida una regresión del verificador); las pruebas anteriores permanecen.
- `odd/tasks/interfaz-autenticacion.md`: seguimiento local, fuera de cualquier commit.

Migraciones, scripts SQL, reglas de PostgreSQL, históricos, `package.json` y lockfile permanecen intactos.

## 3. Rutas disponibles

| Ruta | Estado |
|---|---|
| `/`, `/login` | Login; con sesión verificada dirige a `/cuaderno` |
| `/cuaderno` | Operador: programación/inicio/pendientes; consulta de historial completo pendiente |
| `/reportes` | Ruta protegida; reportes pendientes, sin cifras simuladas |
| `/nuevo-registro` | Solo operador; formulario pendiente y aviso si no hay turno activo |
| `/api/cuenta` | GET protegido con bearer; perfil y contexto, sin caché ni tokens en respuesta |
| `/api/cuaderno` | API existente; interfaz usa la acción `start`, no el cierre completo |
| `/api/health` | Comprobación anterior conservada |

La protección de navegación es del lado cliente. Consultar una URL privada sin ejecutar JavaScript devuelve un shell de verificación, no un redirect HTTP; los endpoints sí rechazan peticiones sin identidad válida.

## 4. Resultados de validación

| Comprobación | Resultado |
|---|---|
| `npm test` | PASS final: 38/38 (34 anteriores + 4 smoke tests con Supabase simulado), exit 0 |
| `npm run lint` | PASS sin advertencias |
| `npm run typecheck` | PASS final, exit 0 |
| `npm run build` | FALLÓ en copia aislada, exit 1: Turbopack no pudo abrir puerto de un proceso local (`Operation not permitted`). Reintento escalado: mismo fallo; no se alteró configuración para ocultarlo |
| `git diff --check` | PASS final, exit 0 |
| Revisión independiente | 11 probes de contexto/roles y shell SSR sin contenido privado: PASS, repetidos por el padre. No prueban hidratación ni flujo Auth real |
| HTTP local, configuración ficticia | `/login`, `/cuaderno`, `/reportes`, `/nuevo-registro`: 200; `/api/cuenta` sin bearer: 401 |
| Navegador y diseño visual | No ejecutado: host de navegador ausente y Computer Use sin permisos |
| Auth/inicio reales, recarga y logout en navegador | Pendientes: no se utilizaron credenciales ni sesiones remotas ambientales |

Las respuestas simuladas de tests no prueban integración real con Auth/PostgreSQL. No se realizaron pruebas de carga ni concurrencia. El servidor local usado para el smoke HTTP se detuvo. El diseño no se declara visualmente verificado ni se afirma que el flujo completo funcione en los cuatro perfiles por haber pasado mocks. El build debe repetirse en un entorno que permita el proceso local de Turbopack. No hubo instalación ni cambios de dependencias para intentar esconder esa restricción.

El render inicial del guard cliente se comprobó con React en servidor: solo «Verificando tu sesión…», sin hijos privados ni acciones operativas. Esta prueba no sustituye al navegador. La revisión independiente hizo una corrección de ruta de su loader temporal antes de ejecutar esa comprobación; no se trató como fallo del producto.

## 5. Prueba manual en la computadora de sustentación

1. Conservar `.env.local` existente; no pegar claves ni contraseñas en el reporte. Ejecutar `npm run dev`; abrir `/login` en portátil y después en vista móvil.
2. Sin sesión, abrir `/cuaderno`, `/reportes` y `/nuevo-registro`: deben dirigir a login tras verificar. No debe aparecer información privada durante la carga.
3. Probar contraseña incorrecta: mensaje en español, sin detalles internos. Luego ingresar con una de las cuatro cuentas existentes; comprobar nombre, rol y código.
4. Operador con asignación vigente: revisar zona, horario programado y hora de consulta (America/Lima). Pulsar **Iniciar turno**: la API debe registrar el ingreso real y mostrar turno iniciado y pendientes. No repetir automáticamente una operación si una conexión falla; usar **Actualizar** para recuperar el estado.
5. Recargar y navegar entre módulos: conservar sesión e ingreso existente, sin crear otra sesión operativa. Verificar caso sin asignación, turno vencido y asignación ya utilizada; no deben habilitar registros no autorizados.
6. Probar técnico y supervisor: sin inicio de turno, sin «Nuevo registro» en menú. Abrir su URL directamente debe mostrar denegación; el servidor existente mantiene rechazo de mutaciones por rol.
7. Reportes/nuevo registro/cierre completo deben decir pendiente, sin simular guardados. En un turno activo el botón de cierre está deshabilitado.
8. **Cerrar sesión**: vuelve a login; recargar y usar atrás no debe mostrar datos privados. La sesión operativa queda intacta. La siguiente autenticación debe recuperar el turno si sigue vigente.

Usar cuentas y entorno ficticio autorizado para el paso 4, porque registra un ingreso real. Esta tarea no ejecutó esa mutación remota. No se requiere ni se solicita compartir contraseñas con el agente.

## 6. Limitaciones y pendientes

- Validación visual y flujo real de los cuatro perfiles requieren el navegador del usuario autorizado. No se afirma que estén verificados de extremo a extremo.
- La hora de contexto proviene del servidor de aplicación y es informativa. La vigencia final y la hora efectiva de ingreso las decide PostgreSQL; no se cambian sus reglas.
- La interfaz no gestiona programación ni corrige asignaciones. Si el turno fue cerrado antes de tiempo, la misma asignación no puede reutilizarse.
- Pendientes se muestran en una lista simple; descripción se escapa como texto. No se implementan edición, finalización, filtros ni reportes en esta etapa.
- RDD sigue desactivado globalmente. Risk: items 2, 3, 4 (autenticación/guardas, helper autenticado compartido y ciclo asíncrono de sesión). Revisión independiente completada sin bloqueo reproducible; conserva pendientes de navegador e integración real.
- Engram no pudo resolver la identidad del proyecto; seguimiento local, espejo pendiente. No se inventó proyecto ni session_id.

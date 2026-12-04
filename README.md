# Cuaderno Digital de Ocurrencias

Prototipo académico para el Área de Distribución de Agua Potable. Incluye la página inicial en español, clientes de Supabase y una comprobación de comunicación sin modificar datos.

## Instalación y ejecución local

1. Abre la carpeta raíz del repositorio en Visual Studio Code. Usa Zsh en macOS o la terminal de Windows.
2. Usa Node.js 22.22.3 (versión comprobada) y npm. Supabase requiere Node.js 22 o superior; las pruebas usan APIs disponibles desde Node.js 22.15. No copies `node_modules` entre Windows y macOS.
3. Instala las versiones registradas en `package-lock.json`. No es necesario reinicializar el proyecto ni actualizar dependencias.

   ```sh
   node --version
   npm --version
   git --version
   npm ci
   ```

4. Configura `.env.local` según la sección siguiente. Si ya existe, conserva sus valores.
5. Ejecuta `npm run dev` y abre `http://localhost:3000`. Deben aparecer el título **Cuaderno Digital de Ocurrencias** y el subtítulo **Área de Distribución de Agua Potable**. Si Next.js indica otro puerto, usa esa dirección.
6. Abre `http://localhost:3000/api/health` para comprobar Supabase.
7. Presiona `Ctrl+C` para detener el servidor.

Los comandos son los mismos en macOS y Windows. Si PowerShell bloquea `npm.ps1`, usa una terminal Command Prompt o ejecuta npm mediante `npm.cmd`, sin desactivar la política de seguridad.

## Configurar Supabase

La página inicial funciona aunque Supabase todavía no esté configurado.

1. En Supabase Dashboard, selecciona el proyecto correcto.
2. En **Connect**, copia **Project URL**; también está en **Settings → Data API**.
3. En **Settings → API Keys**, copia la clave **Publishable key**, que empieza con `sb_publishable_`. No uses claves secretas, `service_role`, contraseñas de PostgreSQL ni tokens personales.
4. Si falta `.env.local`, crea una copia de `.env.example` desde el explorador de VS Code con ese nombre, en la raíz. Completa estas variables únicamente en `.env.local`:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_WITH_YOUR_KEY
   ```

5. Reinicia `npm run dev` después de cambiar las variables. Para producción, vuelve a ejecutar `npm run build`: Next.js incorpora las variables públicas en la compilación.
6. Ejecuta `git check-ignore .env.local`: debe mostrar `.env.local`. Nunca compartas el contenido de ese archivo ni lo añadas con `git add -f`.

`.env.example` queda vacío como plantilla pública. Las variables `NEXT_PUBLIC_` son visibles en el navegador; la clave publicable no sustituye la seguridad de las políticas RLS de PostgreSQL. La migración de este repositorio define el esquema y las políticas; no se aplica automáticamente.

## Etapa inicial de base de datos (referencia histórica)

Estas instrucciones documentan la etapa inicial. La solicitud 003.2 informa que esa migración ya está aplicada: **no volver a ejecutarla ni usar el recorrido antiguo después de actualizar**. Para la etapa vigente consultar la sección 003.2 al final.

1. Verifica el proyecto de demostración y ejecuta el inventario de solo lectura `supabase/demo/preflight.sql` en SQL Editor.
2. Si no hay colisiones, ejecuta completo `supabase/migrations/20261201090000_cuaderno_ocurrencias.sql` una vez, como administrador. No borres objetos existentes.
3. Ejecuta `supabase/seed.sql` para cargar tres zonas, seis reservorios, tres turnos y seis tipos.
4. Crea las cuatro cuentas ficticias en Authentication → Users. No insertes usuarios en `auth.users` mediante SQL ni guardes contraseñas en archivos.
5. Ajusta `v_inicio_demo` en `supabase/demo/configurar_cuentas.sql` y `supabase/demo/recorrido_cinco_minutos.sql` al mismo instante. Los operadores comparten zona con asignaciones ficticias consecutivas y solapadas.
6. Ejecuta las pruebas SQL solo en el proyecto de demostración. Las pruebas concurrentes requieren dos conexiones persistentes.

**Ajustes finales y sesión de cinco minutos:** [guía de demostración](docs/demostracion-cinco-minutos.md).

**Guía paso a paso, resultados reales y pendientes:** [reporte de implementación](docs/reporte-base-datos.md).
**Modelo, Mermaid y diccionario:** [diseño](docs/diseno-base-datos.md).
**Pruebas funcionales y concurrencia:** [guía de pruebas](docs/pruebas-base-datos.md).

Todas las tablas tienen RLS. Las escrituras se realizan mediante funciones; no mediante INSERT/UPDATE/DELETE directos. Auth administra las contraseñas. El healthcheck no prueba estas reglas.

## Qué comprueba `/api/health`

La ruta hace un **GET real** a `/auth/v1/health` del proyecto configurado, con la clave publicable en la cabecera `apikey`. No crea usuarios, no inicia sesiones y no consulta ni modifica tablas. Tiene un límite de espera de cinco segundos, no sigue redirecciones y no almacena respuestas en caché.

| HTTP | Respuesta JSON | Interpretación |
| --- | --- | --- |
| 200 | `{"status":"ok","supabase":"reachable"}` | Supabase respondió correctamente. |
| 503 | `{"status":"error","supabase":"not_configured"}` | Falta una variable o su formato no es válido. |
| 503 | `{"status":"error","supabase":"unreachable"}` | Falló la red, expiró la espera o Supabase rechazó la solicitud. |

La respuesta no incluye URL, claves ni errores internos. Si obtienes 503, comprueba las variables, tu conexión y que el proyecto esté activo en el Dashboard, sin publicar credenciales.

**Alcance:** confirma comunicación con el servicio Auth de Supabase, no permisos RLS, consultas SQL ni disponibilidad de tablas de PostgreSQL. No se usa la raíz `/rest/v1/`, porque la documentación actual indica que no admite claves publicables. Una comprobación de tablas necesitará una tabla y permisos previamente autorizados.

## Verificaciones

Con el servidor de desarrollo detenido, ejecuta estos comandos desde la raíz.

```sh
npm test
npm run lint
npm run typecheck
npm run build
npm start
```

`npm test` incluye comprobaciones textuales del SQL (no ejecutan PostgreSQL) y usa el ejecutor incluido en Node.js para la aplicación: comprueba éxito, configuración inválida o ausente, rechazos, fallos de red y respuestas sin credenciales. Simula Supabase; no reemplaza la comprobación real de `/api/health`. Node.js puede mostrar un aviso experimental por la lectura de TypeScript en estas pruebas.

`lint` revisa el código; `typecheck` comprueba TypeScript; `build` genera producción; `start` sirve esa compilación. No ejecutes `dev` y `start` en el mismo puerto. Comprueba nuevamente la página inicial y `/api/health` en producción.

Los clientes de navegador y servidor se crean al llamar sus funciones, no durante la importación. Ambos usan acceso anónimo, sin persistir ni refrescar sesiones. El cliente de servidor crea una instancia por llamada. No se incorpora `@supabase/ssr` porque todavía no hay autenticación con cookies; deberá evaluarse al implementar inicio de sesión, no antes.

## Carpetas principales

- `app/` contiene la página inicial, la estructura compartida y los estilos.
- `app/api/health/route.ts` comprueba la comunicación con Supabase.
- `lib/supabase/client.ts` exporta `createBrowserSupabaseClient()` para componentes de cliente.
- `lib/supabase/server.ts` exporta `createServerSupabaseClient()` para código de servidor.
- `lib/supabase/config.ts` valida las variables y comparte las opciones de acceso anónimo.
- `tests/` contiene pruebas automatizadas sin dependencias adicionales.
- `docs/` contiene el diseño, el reporte y la guía de pruebas de la base de datos.
- `supabase/migrations/` contiene la migración inicial versionada.
- `supabase/seed.sql` contiene catálogos ficticios.
- `supabase/demo/` contiene el inventario previo y la configuración de cuentas existentes.
- `supabase/tests/` contiene pruebas SQL transaccionales.

## Referencias

- [Variables de entorno de Next.js](https://nextjs.org/docs/app/guides/environment-variables)
- [Claves de API de Supabase y sus limitaciones](https://supabase.com/docs/guides/api/api-keys)
- [Autenticación de servidor de Supabase](https://supabase.com/docs/guides/auth/server-side)

## Modelo funcional 003.2 (preparado, no aplicado)

La migración incremental, API autenticada, pruebas SQL e históricos ficticios independientes están preparados para revisión, no autorizados para ejecución. No se agrega interfaz. Consultar el [reporte](docs/reporte-actualizacion-modelo-funcional.md), [modelo funcional](docs/modelo-funcional.md), [contrato de API](docs/api-cuaderno.md) y [nueva demostración](docs/demostracion-modelo-funcional.md). La demo de cinco minutos y la suite SQL anterior documentan solo el modelo legado; no ejecutarlas después de la migración 003.2.

## Interfaz inicial — etapa 004

`/` y `/login` ofrecen acceso con correo y contraseña de las cuentas existentes. Tras verificar el perfil, `/cuaderno` permite al operador recuperar su programación, iniciar turno y consultar pendientes reales; `/reportes` y `/nuevo-registro` están preparados con alcance pendiente explícito. El cierre completo todavía no está habilitado.

La sesión se conserva mediante Supabase Auth en este navegador. En equipos compartidos, cerrar sesión al terminar; salir de la aplicación no finaliza el turno operativo. Revisar [validación, rutas y prueba manual](docs/reporte-interfaz-autenticacion.md). No se cambian migraciones ni se cargan datos desde la interfaz.

## Cuaderno digital — etapa 005

`/cuaderno` permite consultar historial y pendientes autorizados, buscar, filtrar, paginar y abrir el detalle cronológico de solo lectura. Los filtros actúan sobre todos los registros permitidos, no solo la página visible; no se cambian RLS ni migraciones. [Reporte y comprobaciones manuales](docs/reporte-cuaderno-historial.md).

## Flujo operativo — etapa 006

El operador puede crear ocurrencias, agregar seguimientos, finalizar pendientes con confirmación y cerrar su turno mediante selección explícita. Se conservan las RPC, transacciones y RLS existentes. [Reporte, decisiones y prueba manual](docs/reporte-flujo-operativo.md). Esta tarea solo ejecuta lint, typecheck y diff check; no opera contra Supabase ni compila.

## Dashboard y reportes — etapa 007

`/reportes` incluye seis indicadores, ocho gráficos y filtros de periodo, zona y categoría sobre `resumen_registros`, sin descargar el historial. Inicia con todo el historial autorizado y conserva RLS. [Reporte, validación estática y comprobaciones manuales](docs/reporte-dashboard.md). En esta etapa no se ejecutan pruebas automatizadas, build, servidores ni operaciones remotas; compilación e integración quedan a cargo del usuario.

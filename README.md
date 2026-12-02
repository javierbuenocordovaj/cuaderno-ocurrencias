# Cuaderno Digital de Ocurrencias

Proyecto de titulación técnica orientado al área de distribución de agua potable de una empresa prestadora de servicios de saneamiento. Incluye la página inicial en español, clientes de Supabase y una comprobación de comunicación sin modificar datos.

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

`.env.example` queda vacío como plantilla pública. Las variables `NEXT_PUBLIC_` son visibles en el navegador; la clave publicable no sustituye la seguridad de las políticas RLS de PostgreSQL. Esta tarea no cambia esas políticas ni el esquema.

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

`npm test` usa el ejecutor incluido en Node.js: comprueba éxito, configuración inválida o ausente, rechazos, fallos de red y respuestas sin credenciales. Simula Supabase; no reemplaza la comprobación real de `/api/health`. Node.js puede mostrar un aviso experimental por la lectura de TypeScript en estas pruebas.

`lint` revisa el código; `typecheck` comprueba TypeScript; `build` genera producción; `start` sirve esa compilación. No ejecutes `dev` y `start` en el mismo puerto. Comprueba nuevamente la página inicial y `/api/health` en producción.

Los clientes de navegador y servidor se crean al llamar sus funciones, no durante la importación. Ambos usan acceso anónimo, sin persistir ni refrescar sesiones. El cliente de servidor crea una instancia por llamada. No se incorpora `@supabase/ssr` porque todavía no hay autenticación con cookies; deberá evaluarse al implementar inicio de sesión, no antes.

## Carpetas principales

- `app/` contiene la página inicial, la estructura compartida y los estilos.
- `app/api/health/route.ts` comprueba la comunicación con Supabase.
- `lib/supabase/client.ts` exporta `createBrowserSupabaseClient()` para componentes de cliente.
- `lib/supabase/server.ts` exporta `createServerSupabaseClient()` para código de servidor.
- `lib/supabase/config.ts` valida las variables y comparte las opciones de acceso anónimo.
- `tests/` contiene pruebas automatizadas sin dependencias adicionales.
- `docs/` queda disponible para la documentación del proyecto.
- `supabase/migrations/` queda disponible para futuros cambios al esquema de PostgreSQL.

## Referencias

- [Variables de entorno de Next.js](https://nextjs.org/docs/app/guides/environment-variables)
- [Claves de API de Supabase y sus limitaciones](https://supabase.com/docs/guides/api/api-keys)
- [Autenticación de servidor de Supabase](https://supabase.com/docs/guides/auth/server-side)

# Preparación de la demostración — 008.4

**Preparación documental; ejecución pendiente del estudiante.** La demostración dura siete minutos dentro del máximo de veinte: once de exposición, siete de software y dos de margen. El recorrido está en [el guion](guion-demostracion.md). Todos los datos son ficticios y de uso académico.

## Bloqueo previo: falta el script original

No existe `supabase/demo/historial_demo_pendientes.sql` en el repositorio revisado. El usuario informó que lo ejecutó correctamente en Supabase, pero aquí no se pudo revisar ese archivo en la ruta solicitada. **No se creó, copió, sustituyó ni modificó un reinicio alternativo.** Antes de repetir ensayos, incorporar el archivo original autorizado y revisar que cumpla el escenario siguiente. No usar `historial_realista.sql` ni los antiguos recorridos SQL como sustitutos: no acreditan el reparto 7/0/20 solicitado.

## Escenario inicial esperado

| Comprobación | Esperado antes del ensayo |
|---|---|
| Ocurrencias históricas | 384: 192 actividades y 192 incidencias |
| Estados | 357 finalizadas y 27 pendientes |
| Pendientes por zona | Centro 7, Norte 0 y Sur 20 |
| Carlos Mendoza | Operador de Zona Centro, listo para iniciar |
| Miguel Torres | Operador de Zona Norte, listo para iniciar |
| Programación | Ambos operadores cubiertos durante catorce días, incluida la noche anterior, en America/Lima |
| Sesiones de demostración | Ninguna iniciada |

Estos valores son objetivos de preparación, **no resultados de una consulta ejecutada por el agente**. No iniciar la demostración hasta comprobarlos manualmente.

## Requisitos previos

- Node.js **22.22.3**, recomendado en el README del proyecto, npm y las dependencias existentes instaladas para el sistema operativo del equipo. No se instalaron dependencias en esta tarea.
- El mismo proyecto académico de Supabase usado por la aplicación, con su modelo funcional, catálogos, cuatro cuentas y permisos existentes. No volver a ejecutar migraciones ni configuradores antiguos para preparar esta demostración.
- `.env.local` configurado localmente con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, según `.env.example`. No incluir valores, contraseñas, claves ni archivos de entorno en documentos o capturas. No usar claves administrativas en el frontend.
- Conexión estable a Internet: Supabase es remoto; la aplicación local no constituye un modo sin conexión.

## Preparar los datos

> **Reinicio destructivo:** elimina todos los registros operativos de los ensayos, incluidas anotaciones y turnos, y genera nuevamente el historial ficticio. No es una restauración ni conserva el trabajo del ensayo anterior. Las cuentas, credenciales, catálogos y estructura deben mantenerse.

1. Detener la aplicación local y cerrar las sesiones de navegación de los ensayos. No ejecutar el reinicio mientras alguien registra operaciones.
2. Resolver primero la ausencia del archivo original indicada arriba. En **Supabase SQL Editor**, comprobar el proyecto académico y ejecutar **completo como `postgres`** el script original `supabase/demo/historial_demo_pendientes.sql`. No ejecutar fragmentos ni un script distinto. Si falla, detenerse y resolver la causa; usar `ROLLBACK` si el editor conserva una transacción abortada.
3. Ejecutar completo [`verificar_historial_realista.sql`](../supabase/demo/verificar_historial_realista.sql), de solo lectura, inmediatamente después del reinicio y antes de usar la aplicación.
4. Confirmar `escenario_inicial_correcto=true`, tres filas zonales con `correcto=true`, dos operadores con `listo_para_demostracion=true` y todos los contadores de problemas en cero. Revisar los horarios vigentes y la programación de catorce días; con el esquema de tres turnos diarios y la noche anterior se esperan 43 asignaciones por operador, 86 en total al reiniciar.
5. Al acceder, comprobar Carlos/Centro con siete pendientes y Miguel/Norte sin pendientes, **sin iniciar sus turnos durante esta comprobación previa**. Elegir una franja con margen suficiente antes del fin del turno para completar los siete minutos, sin cruzar su vencimiento. Identificar por fecha, tipo y ubicación una incidencia histórica pendiente de Centro adecuada para finalizar durante el guion. Preferir una fuga; si se elige otro tipo, adaptar la solución antes del ensayo. No modificar registros para preparar esa elección.

El verificador conserva distribución mensual, severidades, tiempos e integridad de autores/sesiones y ausencia de solapamientos. Sus expectativas históricas y cantidades iniciales corresponden al **día y mes de ejecución del reinicio**. Después del ensayo habrá registros del mes actual y otros conteos: no interpretar esos cambios como una corrupción ni usar el verificador para exigir que el ensayo permanezca inmutable.

## Ejecutar la aplicación

**Instrucciones para el estudiante; no ejecutadas en esta tarea.** Desde la raíz del proyecto, con la configuración ya revisada:

```sh
npm run build
npm run start
```

Esperar que la compilación termine correctamente antes de iniciar. Abrir `http://localhost:3000` y confirmar la dirección anunciada por la terminal. Resolver problemas de compilación, puerto o conexión **antes** del ensayo cronometrado. Si cambian código o variables públicas de entorno, volver a compilar; durante los ensayos usar `start`, no depender del servidor de desarrollo.

## Cuentas de demostración

| Nombre | Correo documentado | Rol | Zona o alcance |
|---|---|---|---|
| Carlos Mendoza | `operador.manana@example.com` | Operador | Zona Centro |
| Miguel Torres | `operador.tarde@example.com` | Operador | Zona Norte |
| Luis Herrera | `tecnico@example.com` | Técnico | Consulta de las zonas autorizadas |
| Roberto Salazar | `supervisor@example.com` | Supervisor | Consulta de las zonas autorizadas |

Los correos proceden del configurador existente `supabase/demo/configurar_demo_funcional.sql`; sus identificadores «mañana/tarde» **no limitan** las franjas de demostración asignadas. Confirmar manualmente que coinciden con las cuentas de Auth existentes, sin crear otras ni cambiar credenciales. Usar las contraseñas actuales de forma privada; no forman parte del guion ni de este documento. Luis se documenta, pero no necesita iniciar sesión durante los siete minutos.

## Repetir los ensayos

Reiniciar **antes de cada ensayo completo y antes de la sustentación**, una vez resuelto el archivo faltante. Detener la aplicación, ejecutar el mismo script desde SQL Editor y repetir la verificación. El reinicio debe recalcular los horarios desde el día actual en Lima y dejar los dos operadores sin ingreso, sin reabrir turnos finalizados. No crear botones, endpoints ni funciones para reiniciar desde la aplicación.

Un turno ya utilizado no se vuelve a abrir. Para repetir el flujo desde cero se reinicia todo el escenario académico, aceptando perder los registros del ensayo. Planificar ese paso fuera de los siete minutos y de las pantallas proyectadas al jurado.

## Contingencias

| Problema | Respuesta preparada |
|---|---|
| Internet o Supabase no responde | No prometer funcionamiento offline ni repetir escrituras cuyo resultado sea incierto. Pasar a capturas y explicar la secuencia prevista. |
| Error de autenticación | Comprobar privadamente correo, credencial existente y conexión. No modificar permisos ni mostrar contraseñas; si no se resuelve pronto, usar capturas. |
| Turno previamente finalizado | No reabrirlo. Antes del ensayo, detener la aplicación y realizar el reinicio autorizado; durante la sustentación, usar la evidencia alternativa. |
| Aplicación local no disponible | Revisar previamente compilación, proceso `npm run start` y puerto. No instalar ni depurar en vivo; usar capturas si no se recupera rápidamente. |

Preparar manualmente capturas de acceso, Carlos con pendientes, registro, detalle/seguimiento, cierre, Miguel sin pendientes y reportes del supervisor. Guardarlas accesibles sin conexión, sin secretos ni datos reales; marcarlas como **escenario ficticio académico**. El agente no generó ni comprobó estas capturas. Mantener el máximo global de veinte minutos: no consumir el margen intentando resolver una incidencia técnica larga.

## Validación de esta entrega

Solo revisión estática del verificador, coherencia del recorrido/documentación y `git diff --check`. No se ejecutaron SQL remoto, build, tests, instalaciones, servidores, navegador ni Computer Use; sin commit/push ni cambios en `odd/`. No se modificaron código de aplicación, migraciones, API, autenticación ni RLS. La revisión del reinicio y la reproducción completa siguen pendientes por la ausencia del archivo original en la ruta solicitada.

Risk: none (documentación y consultas de verificación de solo lectura; el reinicio destructivo no se creó ni ejecutó).

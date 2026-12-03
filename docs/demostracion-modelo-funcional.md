# Demostración funcional 003.2

**Preparada, no ejecutada.** No aplicar migración ni cargar datos antes de revisar el reporte. Todos los datos y cuentas de este procedimiento son ficticios.

## Preparación después de aprobación

1. Verificar referencia del proyecto de demostración en Dashboard y obtener copia/exportación de esquema y datos, con procedimiento de restauración probado en otra instancia. No reiniciar la base original.
2. Ejecutar manualmente `supabase/demo/preflight_modelo_funcional.sql`. Revisar estados, autoría de soluciones, superposiciones e IDs. Si hay registros, acordar categoría/tipo/severidad de cada uno y completar `conversion_0032` en una copia revisada de la migración. No inferir desde texto ni asignar severidad por defecto. Si no se pueden clasificar, **detenerse**.
3. Probar la migración nueva completa en una copia aislada con los datos de prueba. La original no se modifica ni se vuelve a aplicar contra el proyecto existente. Conservar los conteos e IDs anteriores y verificar su preservación.
4. Solo con autorización posterior, aplicar `supabase/migrations/20261203090000_modelo_funcional.sql` como `postgres`, completa y en una transacción. Si falla el preflight, no ejecutar fragmentos restantes; hacer ROLLBACK y revisar el motivo.
5. Ejecutar `supabase/demo/configurar_demo_funcional.sql`: reutiliza las cuatro cuentas anteriores, asigna códigos ficticios solo si no existen y programa dos operadores en zonas distintas para los tres turnos de siete días. No cambia nombres, roles, correos ni contraseñas. Las superposiciones con la demo anterior abortan toda la preparación: elegir otro rango, nunca borrar asignaciones para forzarla.
6. Validar la suite nueva en copia aislada y después, con autorización separada, cargar `supabase/demo/historial_doce_meses.sql` como administrador en el proyecto ficticio revisado. Es independiente de la migración y NO se ejecuta durante build, test, seed ni al abrir la aplicación.

La preparación usa por defecto ayer como inicio para incluir la noche que termina hoy. Revisar `v_desde` antes de ejecutarla. Se puede extender el rango con futuras asignaciones completas mediante una revisión del script, no con ventanas de cinco minutos.

## Históricos independientes

La carga genera los doce meses completos anteriores al mes de ejecución. Con fecha diciembre de 2026: diciembre de 2025 a noviembre de 2026. Usa el reloj de PostgreSQL en `America/Lima`, no el reloj del navegador.

Genera 120 asignaciones/sesiones (cinco días por mes, dos operadores), incluidas 24 sesiones sin registros ni seguimientos, unos 384 registros con variación de ambas categorías, diez tipos, tres severidades de incidencias, pendientes/finalizados y tres zonas. Los pendientes se siguen o finalizan en sesiones posteriores de la misma zona; el creador original se mantiene. Todas las sesiones históricas están cerradas y no hay fechas futuras.

Los IDs son deterministas. El lote no toca registros anteriores ajenos: los seguimientos heredados se limitan a IDs del propio lote. Si detecta carga previa, IDs ocupados, roles/códigos incompatibles o superposiciones, aborta y revierte toda la carga. No repetir ni borrar para forzarla. No usa contraseñas, no crea Auth users ni cambia RLS, triggers o privilegios.

Las horas históricas se insertan con la cuenta administradora, mediante constraints y triggers normales. Esto no habilita a un operador a backdatear una RPC ni entrega permisos administrativos a la aplicación.

## Recorrido sin ventana artificial

En cada paso usar el JWT de la cuenta correspondiente, obtenido por Supabase Auth. No compartir ni versionar tokens.

1. Operador `OP-DEMO-001`: POST `start`; revisar ingreso automático, zona Norte y pendientes. Repetir debe dar 409.
2. Operador `OP-DEMO-002`: POST `start` en la misma franja, zona Centro. Cada uno debe ver solo su zona, y no poder actualizar la otra. Si una sesión vencida ocupaba al operador o a la zona, se registra su cierre administrativo y se mantiene salida desconocida; no se finalizan sus pendientes.
3. Crear actividad sin severidad y una incidencia con severidad. Dejar un registro pendiente; crear otro ya finalizado. Agregar seguimiento al pendiente y, si hay uno heredado en la zona, mostrar el autor original separado del actualizador.
4. GET `current`: revisar registros del turno, pendientes heredados y sus cambios. POST `close` con arreglo explícito de IDs a finalizar; omitir el que debe continuar pendiente. No se esperan ocho horas.
5. Intentar cerrar otra vez o registrar después del cierre: debe rechazarse. Los finalizados conservan estado y los omitidos siguen pendientes. Una asignación cerrada no se reinicia; la siguiente ejecución usa una nueva asignación completa.
6. El segundo operador puede cerrar sin haber creado registros. No se requiere confirmación de relevo, técnico ni supervisor.
7. Técnico y supervisor: consultar cuaderno, pendientes y reportes globales; toda mutación debe denegarse. Supervisor puede filtrar por operador y ver actividades consolidadas.
8. Comprobar totales de registros (NO eventos), filtros nocturnos, meses, estado histórico de cada seguimiento separado del actual y resolución media solo de incidencias finalizadas. No presentar volumen como productividad.

Para evidenciar un pendiente heredado por otro operador sin esperar el cambio de turno, consultar los históricos y sus anotaciones; no fingir un relevo actual modificando el reloj o superponiendo programaciones. La herencia en vivo ocurre en la siguiente asignación autorizada de esa zona.

## Pruebas SQL pendientes

En una instancia aislada con cuentas/perfiles ficticios existentes y sin programación vigente de los operadores, ejecutar:

```sh
psql "$DATABASE_URL_DEMO_AISLADA" -X -v ON_ERROR_STOP=1 -f supabase/tests/modelo_funcional.sql
```

La variable de conexión debe gestionarse fuera del repositorio; no imprimirla ni pegarla en el reporte. La suite usa transacción y ROLLBACK. No usar `supabase/tests/reglas.sql` después de la nueva migración: es evidencia del modelo anterior. `supabase/tests/concurrencia_modelo.sql` contiene el protocolo manual de dos conexiones; no se ha ejecutado.

## Revisión 003.3 de los scripts

Los scripts de programación e históricos no requieren modificar sus INSERT: las sesiones históricas tienen salidas reales ficticias coherentes, y el nuevo cierre administrativo es opcional y no se presenta como salida. No se alteraron las fechas ni se añadieron ventanas artificiales. La suite SQL agrega sesiones vencidas sin salida, continuidad por operador/zona, RLS con perfiles inactivos, estados de eventos, promedio de solo incidencias y FKs cruzadas. Nada de ello se ejecutó en Supabase.

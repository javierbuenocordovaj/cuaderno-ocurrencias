-- Read-only inventory. Project reference must ALSO be verified in Dashboard.
select current_database() as base, current_user as ejecutor, version() as version;
select table_schema, table_name from information_schema.tables
where table_schema = 'public' order by table_name;
select n.nspname as esquema, p.proname as funcion, pg_get_function_identity_arguments(p.oid) as argumentos
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'cuaderno_privado' or (n.nspname = 'public' and p.proname in
  ('registrar_ocurrencia','registrar_anotacion','registrar_solucion','confirmar_cierre','entregar_relevo','recibir_relevo'));
select nspname from pg_namespace where nspname = 'cuaderno_privado';
-- Inspect existing policies on any colliding proposed table before proceeding.
select schemaname, tablename, policyname from pg_policies where schemaname = 'public';

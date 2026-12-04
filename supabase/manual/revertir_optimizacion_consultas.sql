-- Optional manual rollback: restore the previous history helper BEFORE running.
-- Never run while optimized code is serving requests. No CASCADE, data or RLS edits.
begin;
drop function if exists public.consultar_historial_detalle(uuid);
drop function if exists public.consultar_historial_pagina(jsonb,text,integer);
drop function if exists cuaderno_privado.normalizar_busqueda(text);
commit;
notify pgrst, 'reload schema';

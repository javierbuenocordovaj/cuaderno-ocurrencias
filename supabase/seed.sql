-- Fictional catalog data only. Safe to rerun: never overwrites existing values.

begin;

insert into public.zonas (id, nombre, descripcion) values
  ('10000000-0000-4000-8000-000000000001', 'Zona Norte', 'Zona operativa ficticia'),
  ('10000000-0000-4000-8000-000000000002', 'Zona Centro', 'Zona operativa ficticia'),
  ('10000000-0000-4000-8000-000000000003', 'Zona Sur', 'Zona operativa ficticia')
on conflict (id) do nothing;

insert into public.reservorios (id, zona_id, nombre) values
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Reservorio 1-1'),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Reservorio 1-2'),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002', 'Reservorio 2-1'),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', 'Reservorio 2-2'),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000003', 'Reservorio 3-1'),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000003', 'Reservorio 3-2')
on conflict (id) do nothing;

insert into public.turnos (id, nombre, hora_inicio, hora_fin) values
  ('30000000-0000-4000-8000-000000000001', 'Mañana', '04:30', '13:00'),
  ('30000000-0000-4000-8000-000000000002', 'Tarde', '13:00', '21:30'),
  ('30000000-0000-4000-8000-000000000003', 'Noche', '21:30', '06:00')
on conflict (id) do nothing;

insert into public.tipos_ocurrencia (id, nombre) values
  ('40000000-0000-4000-8000-000000000001', 'Fuga de agua'),
  ('40000000-0000-4000-8000-000000000002', 'Falta de agua'),
  ('40000000-0000-4000-8000-000000000003', 'Maniobra operativa'),
  ('40000000-0000-4000-8000-000000000004', 'Verificación'),
  ('40000000-0000-4000-8000-000000000005', 'Incidencia en reservorio'),
  ('40000000-0000-4000-8000-000000000006', 'Otros')
on conflict (id) do nothing;

commit;

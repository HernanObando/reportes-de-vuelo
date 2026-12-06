-- Mejoras 1, revisión (ADR-0008 y ADR-0015): cada fila de servicios_mantenimiento dice si es un
-- servicio realizado o un ajuste manual de «faltan para el próximo servicio». No cambia la regla de la
-- base de servicio (manda la fila más reciente, sea del tipo que sea) ni la RLS.

alter table public.servicios_mantenimiento
  add column tipo text not null default 'servicio'
    constraint servicios_mantenimiento_tipo_check check (tipo in ('servicio', 'ajuste'));

-- Los ajustes registrados antes de existir la columna se reconocen por su nota.
update public.servicios_mantenimiento
  set tipo = 'ajuste'
  where notas like 'Ajuste manual:%';

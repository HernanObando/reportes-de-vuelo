-- Corrige SKGO y agrega SKGY (decisión de Darío, Fase 2).
--
-- La semilla de 20261128202445_esquema_inicial.sql (5.6) copió del prototipo la fila
-- 'SKGO' con la descripción 'Zipaquirá/Guaymaral SKGY'. SKGO es Cartago (Santa Ana) y
-- Guaymaral es SKGY.
--
-- La tabla aeropuertos solo tiene codigo_oaci y descripcion (texto libre): el nombre,
-- la ciudad y el departamento van en la descripción.

update public.aeropuertos
set descripcion = 'Cartago (Santa Ana), Cartago, Valle del Cauca'
where codigo_oaci = 'SKGO';

insert into public.aeropuertos (codigo_oaci, descripcion)
values ('SKGY', 'Guaymaral, Chía, Cundinamarca')
on conflict (codigo_oaci) do nothing;

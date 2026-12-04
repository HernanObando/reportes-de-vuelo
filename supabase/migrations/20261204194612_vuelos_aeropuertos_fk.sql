-- Aeropuertos en uso (ADR-0005, decisión 22; aprobada por Darío en la Fase 4.1).
--
-- vuelos.origen y vuelos.destino pasan a ser clave foránea de aeropuertos.codigo_oaci
-- (que ya es único). Así la base impide, en la misma operación, eliminar un aeropuerto o
-- cambiarle el código si algún vuelo lo usa, aunque dos personas actúen a la vez, y un
-- vuelo solo se puede guardar con un aeropuerto de la lista (activo o inactivo).
--
-- Antes de aplicarla se comprobó en solo lectura que no hay vuelos (0 filas), así que no
-- hay códigos huérfanos que la rechacen.

alter table public.vuelos
  add constraint vuelos_origen_fkey
    foreign key (origen) references public.aeropuertos (codigo_oaci)
    on update restrict on delete restrict,
  add constraint vuelos_destino_fkey
    foreign key (destino) references public.aeropuertos (codigo_oaci)
    on update restrict on delete restrict;

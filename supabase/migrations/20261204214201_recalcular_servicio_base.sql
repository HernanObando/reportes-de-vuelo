-- Servicios de mantenimiento (Fase 5.2): la base de servicio sigue al servicio más reciente.
--
-- Hasta ahora solo el trigger actualizar_servicio_base (al INSERTAR un servicio) ponía
-- aeronaves.servicio_base_min = horas del servicio. Al EDITAR las horas del último servicio o al
-- ELIMINARLO la base no cambiaba: la aeronave quedaba "Al día" con un servicio que ya no existe
-- o con unas horas que ya no son las del servicio.
--
-- Ahora, tras editar la fecha o las horas de un servicio, o tras eliminar uno, la base pasa a las
-- horas del servicio MÁS RECIENTE de esa aeronave (por fecha y, si empatan, por creación). Si no
-- queda ningún servicio, la base se deja como está (no se conoce el valor anterior al primer
-- servicio); se ajusta con "Editar aeronave". Lo que hace el trigger de INSERT no cambia.
--
-- Igual que actualizar_servicio_base, la función corre con los permisos de quien edita: solo el
-- director y el admin pueden editar o eliminar servicios y actualizar aeronaves (RLS).

create or replace function privado.recalcular_servicio_base()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_aeronave uuid;
  v_horas integer;
begin
  v_aeronave := case when tg_op = 'DELETE' then old.aeronave_id else new.aeronave_id end;

  select s.horas_aeronave_min
    into v_horas
  from public.servicios_mantenimiento s
  where s.aeronave_id = v_aeronave
  order by s.fecha desc, s.created_at desc
  limit 1;

  if found then
    update public.aeronaves
    set servicio_base_min = v_horas
    where id = v_aeronave;
  end if;
  return null;
end;
$$;

create trigger recalcular_servicio_base
  after update of fecha, horas_aeronave_min or delete on public.servicios_mantenimiento
  for each row execute function privado.recalcular_servicio_base();

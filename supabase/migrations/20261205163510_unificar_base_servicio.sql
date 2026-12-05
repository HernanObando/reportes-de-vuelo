-- Servicios de mantenimiento: la base de servicio sale SIEMPRE del servicio más reciente
-- (decisión de Darío tras la prueba manual de la Fase 5.2, ADR-0008).
--
-- Antes: al insertar, la base tomaba las horas del servicio insertado (aunque fuera más antiguo
-- que el último) y, al eliminar el único servicio, se quedaba en las horas del servicio borrado:
-- la base original de la aeronave se perdía.
--
-- Ahora:
-- - aeronaves.servicio_base_inicial_min guarda la base anterior a cualquier servicio.
-- - Con servicios, servicio_base_min = horas del más reciente (fecha, luego creación, luego id).
-- - Sin servicios, servicio_base_min = servicio_base_inicial_min.
-- - Al crear o editar una aeronave sin servicios, lo que se escribe en servicio_base_min es
--   también su base inicial. Con servicios, la base la manda el más reciente.
-- Las funciones corren con los permisos de quien edita (RLS: director y admin).

-- 1. Base sin servicios ("horas al último servicio" antes de registrar servicios en la app)
alter table public.aeronaves
  add column servicio_base_inicial_min integer not null default 0
    check (servicio_base_inicial_min >= 0);

do $$ begin
  if exists (select 1 from public.servicios_mantenimiento) then
    raise exception 'Hay servicios registrados: revisar el relleno antes de aplicar';
  end if;
end $$;
update public.aeronaves set servicio_base_inicial_min = servicio_base_min;

-- 2. Aeronaves: con servicios, la base SIEMPRE es la del más reciente;
--    sin servicios, lo que se escriba es también la base inicial.
create or replace function privado.fijar_base_de_servicio()
returns trigger language plpgsql set search_path = '' as $$
declare v_horas integer;
begin
  select s.horas_aeronave_min into v_horas
  from public.servicios_mantenimiento s
  where s.aeronave_id = new.id
  order by s.fecha desc, s.created_at desc, s.id desc
  limit 1;
  if found then
    new.servicio_base_min := v_horas;
  else
    new.servicio_base_inicial_min := new.servicio_base_min;
  end if;
  return new;
end; $$;

create trigger fijar_base_de_servicio
  before insert or update of servicio_base_min on public.aeronaves
  for each row execute function privado.fijar_base_de_servicio();

-- 3. Servicios: una sola regla al insertar, editar o eliminar.
create or replace function privado.recalcular_servicio_base()
returns trigger language plpgsql set search_path = '' as $$
declare v_aeronave uuid;
begin
  foreach v_aeronave in array case tg_op
      when 'INSERT' then array[new.aeronave_id]
      when 'DELETE' then array[old.aeronave_id]
      else array[old.aeronave_id, new.aeronave_id] end loop
    update public.aeronaves a
    set servicio_base_min = coalesce(
      (select s.horas_aeronave_min from public.servicios_mantenimiento s
       where s.aeronave_id = a.id
       order by s.fecha desc, s.created_at desc, s.id desc limit 1),
      a.servicio_base_inicial_min)
    where a.id = v_aeronave;
  end loop;
  return null;
end; $$;

drop trigger actualizar_servicio_base on public.servicios_mantenimiento;
drop function privado.actualizar_servicio_base();
drop trigger recalcular_servicio_base on public.servicios_mantenimiento;
create trigger recalcular_servicio_base
  after insert or update of fecha, horas_aeronave_min, aeronave_id or delete
  on public.servicios_mantenimiento
  for each row execute function privado.recalcular_servicio_base();

revoke execute on function
  privado.fijar_base_de_servicio(),
  privado.recalcular_servicio_base()
from public;

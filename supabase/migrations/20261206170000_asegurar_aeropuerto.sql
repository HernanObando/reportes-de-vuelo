-- Mejoras 1 (C): al registrar un vuelo se puede escribir cualquier código OACI de 4 letras. Si el
-- aeropuerto no existe se crea (activo, «Sin descripción») para respetar la clave foránea
-- vuelos_origen_fkey / vuelos_destino_fkey. El piloto no puede insertar en aeropuertos (RLS: solo
-- director y admin), por eso esta función es SECURITY DEFINER: corre con los permisos de su dueño,
-- pero solo hace UNA cosa (insertar si no existe) y valida su entrada. No modifica ni borra nada.

create or replace function privado.asegurar_aeropuerto(p_codigo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigo text := upper(btrim(coalesce(p_codigo, '')));
begin
  -- Solo usuarios con un rol activo (piloto, director o admin).
  if (select privado.rol_actual()) is null then
    raise exception 'No tienes permiso para registrar aeropuertos.' using errcode = '42501';
  end if;
  if v_codigo !~ '^[A-Z]{4}$' then
    raise exception 'El código OACI debe tener 4 letras (A–Z).' using errcode = '22023';
  end if;
  insert into public.aeropuertos (codigo_oaci, descripcion, activo)
  values (v_codigo, 'Sin descripción', true)
  on conflict (codigo_oaci) do nothing;
end;
$$;

create or replace function public.asegurar_aeropuerto(p_codigo text)
returns void
language sql
security invoker
set search_path = ''
as $$
  select privado.asegurar_aeropuerto(p_codigo)
$$;

revoke execute on function
  privado.asegurar_aeropuerto(text),
  public.asegurar_aeropuerto(text)
from public, anon;

grant execute on function
  privado.asegurar_aeropuerto(text),
  public.asegurar_aeropuerto(text)
to authenticated;

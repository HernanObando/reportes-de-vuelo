-- Avisos del registro de vuelo (Fase 4.1): dos funciones seguras.
--
-- El piloto no puede leer la programación ni los vuelos de otros (RLS, ADR-0002), pero al
-- registrar un vuelo la pantalla avisa (sin bloquear) si el piloto o el copiloto tiene LIBRE
-- o VACACIONES ese día y si con el vuelo alguien supera un límite de horas. Para eso cada
-- función devuelve SOLO lo necesario y solo para las personas del vuelo:
--
--   estado_programado_del_dia(fecha, tripulantes)
--     -> (tripulante, estado) solo si el estado programado de ese día es 'libre' o
--        'vacaciones'. No devuelve ningún otro estado ni ningún otro día.
--   horas_para_limites(fecha, tripulantes)
--     -> (tripulante, día, minutos, origen) con el tiempo total ya sumado por día desde el
--        inicio del periodo más largo que cuenta (año o trimestre) hasta hoy. No devuelve
--        aeronave, ruta, copiloto ni ningún otro dato del vuelo.
--
-- Quién puede usarlas (la lógica vive en privado.*, security definer, como el resto del
-- esquema; las funciones de public son un envoltorio security invoker, igual que las vistas
-- tripulantes_directorio y aeronaves_minutos_vuelo):
--   - director y admin: para cualquier tripulante;
--   - piloto: solo si su propio tripulante está en la lista consultada (o sea, para las
--     personas de un vuelo en el que él participa);
--   - nadie más (sin sesión o sin rol: no devuelven filas);
--   - máximo 2 tripulantes por consulta (piloto y copiloto).

-- 1. Estado programado del día (solo LIBRE o VACACIONES)
create or replace function privado.estado_programado_del_dia(p_fecha date, p_tripulantes uuid[])
returns table (tripulante_id uuid, estado text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.tripulante_id, d.estado_programado
  from public.programacion_dias d
  where d.fecha = p_fecha
    and d.tripulante_id = any (p_tripulantes)
    and d.estado_programado in ('libre', 'vacaciones')
    and cardinality(p_tripulantes) <= 2
    and (
      (select privado.es_director())
      or (
        (select privado.es_piloto())
        and (select privado.tripulante_actual()) = any (p_tripulantes)
      )
    )
$$;

-- 2. Horas por día para evaluar los límites (tiempo total, base de horas: ADR-0002)
create or replace function privado.horas_para_limites(p_fecha date, p_tripulantes uuid[])
returns table (tripulante_id uuid, fecha date, minutos integer, origen text)
language sql
stable
security definer
set search_path = ''
as $$
  with permitido as (
    select 1
    where cardinality(p_tripulantes) <= 2
      and (
        (select privado.es_director())
        or (
          (select privado.es_piloto())
          and (select privado.tripulante_actual()) = any (p_tripulantes)
        )
      )
  ),
  desde as (
    -- Periodo más largo: el año calendario o, si empieza antes, el trimestre (mes y 2 previos).
    select least(
      date_trunc('year', p_fecha::timestamp),
      date_trunc('month', p_fecha::timestamp) - interval '2 months'
    )::date as dia
  )
  select x.tripulante_id, v.fecha, sum(v.tiempo_total_min)::integer, 'vuelo'::text
  from permitido, desde, public.vuelos v
  cross join lateral (values (v.piloto_id), (v.copiloto_id)) as x (tripulante_id)
  where v.fecha >= desde.dia
    and x.tripulante_id = any (p_tripulantes)
  group by x.tripulante_id, v.fecha
  union all
  select h.tripulante_id, h.fecha, h.minutos, 'importada'::text
  from permitido, desde, public.horas_importadas h
  where h.fecha >= desde.dia
    and h.tripulante_id = any (p_tripulantes)
    and h.minutos > 0
$$;

-- 3. Envoltorios en public (los que ve la API) y permisos
create or replace function public.estado_programado_del_dia(p_fecha date, p_tripulantes uuid[])
returns table (tripulante_id uuid, estado text)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from privado.estado_programado_del_dia(p_fecha, p_tripulantes)
$$;

create or replace function public.horas_para_limites(p_fecha date, p_tripulantes uuid[])
returns table (tripulante_id uuid, fecha date, minutos integer, origen text)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from privado.horas_para_limites(p_fecha, p_tripulantes)
$$;

revoke execute on function
  privado.estado_programado_del_dia(date, uuid[]),
  privado.horas_para_limites(date, uuid[]),
  public.estado_programado_del_dia(date, uuid[]),
  public.horas_para_limites(date, uuid[])
from public, anon;

grant execute on function
  privado.estado_programado_del_dia(date, uuid[]),
  privado.horas_para_limites(date, uuid[]),
  public.estado_programado_del_dia(date, uuid[]),
  public.horas_para_limites(date, uuid[])
to authenticated;

-- Fase 9.3b — Vuelos externos (ADR-0021): vuelos que un piloto hace por fuera de la compañía, en
-- una aeronave que no es de la flota. Van en su bitácora (ADR-0019) y cuentan en sus horas y
-- límites de fatiga, pero NO en los reportes de la Aerocivil, el Historial, las horas de la flota,
-- los indicadores, las estadísticas ni las cartas y certificados de horas de la compañía: todo eso
-- lee public.vuelos, y los externos van en una tabla aparte.
--
-- Agrega: la tabla vuelos_externos, su función privado.vuelo_externo_es_propio, la columna
-- adjuntos.vuelo_externo_id y el bucket privado vuelos-externos-soportes.
-- Cambia dos cosas existentes (aprobadas por Darío al aprobar esta migración (14-dic-2026)):
--   a) Las tres restricciones de public.adjuntos se reemplazan para aceptar un quinto dueño (el
--      vuelo externo); los cuatro casos que ya existían quedan exactamente iguales.
--   b) privado.horas_para_limites (aviso de límites al registrar un vuelo) suma también los vuelos
--      externos del tripulante, con origen 'externo'; lo que ya devolvía queda igual.
--
-- Pendiente de aprobación de Darío: primero `supabase db push --dry-run`, después aplicar.

-- 1. Vuelos externos. La aeronave se escribe a mano (no es de la flota). Las horas se guardan tal
--    como se reportan, con su referencia (COL o UTC, obligatoria y sin valor por defecto: se escoge
--    al registrar, ADR-0020). El tiempo total es de encendido a apagado (con cruce de medianoche)
--    y los instrumentos no pasan del tiempo total. El cargo dice en qué columnas de la bitácora van
--    las horas: copiloto → COPILOTO, autonomo (piloto al mando) → AUTÓNOMO, entrenamiento → ESCUELA.
--    on delete restrict, igual que los vuelos: no se borra un tripulante con vuelos externos.
create table public.vuelos_externos (
  id uuid primary key default gen_random_uuid(),
  tripulante_id uuid not null references public.tripulantes (id) on delete restrict,
  fecha date not null,
  aeronave_marca text not null
    check (btrim(aeronave_marca) <> '' and char_length(aeronave_marca) <= 60),
  aeronave_clase text not null check (aeronave_clase in ('Bimo', 'Mono')),
  aeronave_tipo text not null
    check (btrim(aeronave_tipo) <> '' and char_length(aeronave_tipo) <= 30),
  matricula text not null
    check (matricula <> '' and matricula = upper(btrim(matricula)) and char_length(matricula) <= 20),
  aeronave_motor text check (btrim(aeronave_motor) <> '' and char_length(aeronave_motor) <= 60),
  aeronave_hp integer check (aeronave_hp > 0),
  origen text not null check (origen ~ '^[A-Z]{4}$'),
  destino text not null check (destino ~ '^[A-Z]{4}$'),
  compania text not null check (btrim(compania) <> '' and char_length(compania) <= 100),
  cargo text not null check (cargo in ('copiloto', 'autonomo', 'entrenamiento')),
  referencia_horaria text not null check (referencia_horaria in ('COL', 'UTC')),
  hora_encendido time not null,
  hora_apagado time not null,
  tiempo_total_min integer not null check (tiempo_total_min > 0),
  tiempo_instrumentos_min integer check (tiempo_instrumentos_min >= 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,

  -- Duración = apagado - encendido; si es negativa suma 1440 (cruce de medianoche), como en vuelos.
  constraint vuelos_externos_tiempo_total_coherente check (
    tiempo_total_min =
      (((extract(epoch from (hora_apagado - hora_encendido)) / 60)::integer + 1440) % 1440)
  ),
  constraint vuelos_externos_instrumentos_no_superan_total
    check (coalesce(tiempo_instrumentos_min, 0) <= tiempo_total_min)
);

create index vuelos_externos_tripulante_fecha_idx
  on public.vuelos_externos (tripulante_id, fecha);
create index vuelos_externos_fecha_idx on public.vuelos_externos (fecha);

-- Quién y cuándo, y auditoría: los mismos disparadores que las demás tablas.
create trigger fijar_metadatos before insert or update on public.vuelos_externos
  for each row execute function privado.fijar_metadatos();
create trigger registrar_auditoria after insert or update or delete on public.vuelos_externos
  for each row execute function privado.registrar_auditoria();

-- Permisos explícitos (los automáticos están apagados).
alter table public.vuelos_externos enable row level security;
revoke all on table public.vuelos_externos from anon, authenticated;
grant select, insert, update, delete on public.vuelos_externos to authenticated;

-- El piloto ve y registra los suyos; director y admin ven, registran, corrigen y borran todos.
create policy vuelos_externos_select_director on public.vuelos_externos
  for select to authenticated
  using ((select privado.es_director()));
create policy vuelos_externos_select_propio on public.vuelos_externos
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy vuelos_externos_insert_director on public.vuelos_externos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy vuelos_externos_insert_piloto on public.vuelos_externos
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and tripulante_id = (select privado.tripulante_actual())
  );
create policy vuelos_externos_update_director on public.vuelos_externos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy vuelos_externos_delete_director on public.vuelos_externos
  for delete to authenticated
  using ((select privado.es_director()));

-- ¿El vuelo externo es del tripulante actual? Igual que privado.sesion_simulador_es_propia: recibe
-- texto para usarla también con la carpeta de Storage (storage.foldername).
create or replace function privado.vuelo_externo_es_propio(p_vuelo_externo_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.vuelos_externos e
    where e.id::text = p_vuelo_externo_id
      and e.tripulante_id = privado.tripulante_actual()
  )
$$;

revoke execute on function privado.vuelo_externo_es_propio(text) from public;
grant execute on function privado.vuelo_externo_es_propio(text) to authenticated;

-- 2. Soporte (opcional) del vuelo externo en public.adjuntos: columna nueva del dueño (borrar el
--    vuelo externo borra la fila del adjunto, como los demás dueños) y las tres restricciones con
--    el quinto caso. Se quitan sin «if exists»: si un nombre no coincide, la migración falla entera
--    y no deja nada a medias. Los nombres son los que dejó 20261212150000_bitacora_de_pilotos.sql.
alter table public.adjuntos
  add column vuelo_externo_id uuid
    references public.vuelos_externos (id) on delete cascade;

create index adjuntos_vuelo_externo_idx on public.adjuntos (vuelo_externo_id);

alter table public.adjuntos
  drop constraint adjuntos_bucket_check,
  drop constraint adjuntos_un_dueno,
  drop constraint adjuntos_bucket_y_ruta_coherentes;

alter table public.adjuntos
  add constraint adjuntos_bucket_check check (
    bucket in (
      'vuelos-adjuntos',
      'mantenimiento-adjuntos',
      'tripulacion-certificados',
      'simulador-certificados',
      'vuelos-externos-soportes'
    )
  ),
  add constraint adjuntos_un_dueno check (
    num_nonnulls(vuelo_id, servicio_id, certificado_id, sesion_simulador_id, vuelo_externo_id) = 1
  ),
  add constraint adjuntos_bucket_y_ruta_coherentes check (
    (vuelo_id is not null and bucket = 'vuelos-adjuntos'
      and ruta like vuelo_id::text || '/%')
    or (servicio_id is not null and bucket = 'mantenimiento-adjuntos'
      and ruta like servicio_id::text || '/%')
    or (certificado_id is not null and bucket = 'tripulacion-certificados'
      and ruta like certificado_id::text || '/%')
    or (sesion_simulador_id is not null and bucket = 'simulador-certificados'
      and ruta like sesion_simulador_id::text || '/%')
    or (vuelo_externo_id is not null and bucket = 'vuelos-externos-soportes'
      and ruta like vuelo_externo_id::text || '/%')
  );

-- El tripulante ve y sube los soportes de sus vuelos externos. Políticas nuevas (permisivas, se
-- suman a las actuales, que no cambian): director y admin ya lo pueden todo con las actuales.
create policy adjuntos_select_vuelo_externo_propio on public.adjuntos
  for select to authenticated
  using (
    vuelo_externo_id is not null
    and privado.vuelo_externo_es_propio(vuelo_externo_id::text)
  );
create policy adjuntos_insert_vuelo_externo_piloto on public.adjuntos
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and vuelo_externo_id is not null
    and privado.vuelo_externo_es_propio(vuelo_externo_id::text)
  );

-- 3. Bucket privado vuelos-externos-soportes: <vuelo_externo_id>/<archivo>. Mismos límites que
--    los demás buckets de archivos (10 MB; PDF, JPG o PNG) y mismas reglas que
--    simulador-certificados: el director todo; el piloto descarga y sube los de sus vuelos
--    externos (sin upsert: no tiene update).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vuelos-externos-soportes',
  'vuelos-externos-soportes',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
);

create policy vuelos_externos_soportes_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'vuelos-externos-soportes'
    and (
      (select privado.es_director())
      or privado.vuelo_externo_es_propio((storage.foldername(name))[1])
    )
  );
create policy vuelos_externos_soportes_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'vuelos-externos-soportes'
    and (
      (select privado.es_director())
      or (
        (select privado.es_piloto())
        and privado.vuelo_externo_es_propio((storage.foldername(name))[1])
      )
    )
  );
create policy vuelos_externos_soportes_update on storage.objects
  for update to authenticated
  using (bucket_id = 'vuelos-externos-soportes' and (select privado.es_director()))
  with check (bucket_id = 'vuelos-externos-soportes' and (select privado.es_director()));
create policy vuelos_externos_soportes_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'vuelos-externos-soportes' and (select privado.es_director()));

-- 4. Aviso de límites al registrar un vuelo (Fase 4.1): la misma función, con los mismos permisos y
--    la misma firma, que ahora suma también los vuelos externos del tripulante (origen 'externo').
--    La app no los cuenta como «mes con vuelos» para la regla de las horas importadas (propuesta
--    de Claude Code, aceptada por Darío al aprobar esta migración). create or replace conserva
--    los permisos de la función.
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
  union all
  select e.tripulante_id, e.fecha, sum(e.tiempo_total_min)::integer, 'externo'::text
  from permitido, desde, public.vuelos_externos e
  where e.fecha >= desde.dia
    and e.tripulante_id = any (p_tripulantes)
  group by e.tripulante_id, e.fecha
$$;

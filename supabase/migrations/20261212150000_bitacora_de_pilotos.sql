-- Fase 9.3a — Bitácora de horas de pilotos (ADR-0019). Solo agrega: columnas nuevas en aeronaves
-- (todas opcionales), la referencia horaria de cada vuelo (COL o UTC) y una tabla nueva con las
-- horas previas de cada piloto o copiloto. No borra ni cambia columnas existentes.
--
-- Pendiente de aprobación de Darío: primero `supabase db push --dry-run`, después aplicar.

-- 1. Características del avión para la bitácora (MARCA, CLASE, TIPO, MARCA MOTOR y H.P.).
--    Ejemplos de Darío: Navajo = Piper / Bimo / PA31; Caravan = Cessna / Mono / C208.
--    Las edita quien ya edita aeronaves (políticas actuales de aeronaves, sin cambios).
alter table public.aeronaves
  add column marca text check (char_length(marca) <= 60),
  add column clase text check (clase in ('Bimo', 'Mono')),
  add column tipo text check (char_length(tipo) <= 30),
  add column marca_motor text check (char_length(marca_motor) <= 60),
  add column hp integer check (hp > 0);

-- 2. Referencia horaria del vuelo (ADR-0020): los vuelos nacionales se reportan en hora local de
--    Colombia (COL) y los internacionales o fuera del país en UTC. Las horas se guardan tal como se
--    reportan; la app las pasa a hora Colombia (UTC − 5 h) donde necesita la hora del día. Los
--    vuelos que ya existen quedan en COL (valor por defecto); la importación también carga COL.
alter table public.vuelos
  add column referencia_horaria text not null default 'COL'
    check (referencia_horaria in ('COL', 'UTC'));

-- 3. Horas previas del piloto: lo que trae su bitácora en papel hasta la fecha de corte, por
--    columna de la bitácora. Todas opcionales (0 por defecto). Los vuelos de la app en la fecha
--    de corte o antes no se suman en la bitácora: ya están en estas horas.
create table public.horas_previas_tripulante (
  id uuid primary key default gen_random_uuid(),
  tripulante_id uuid not null unique references public.tripulantes (id) on delete cascade,
  fecha_corte date,
  copiloto_dia_min integer not null default 0 check (copiloto_dia_min >= 0),
  copiloto_noche_min integer not null default 0 check (copiloto_noche_min >= 0),
  copiloto_instrumentos_min integer not null default 0 check (copiloto_instrumentos_min >= 0),
  autonomo_dia_min integer not null default 0 check (autonomo_dia_min >= 0),
  autonomo_noche_min integer not null default 0 check (autonomo_noche_min >= 0),
  autonomo_instrumentos_min integer not null default 0 check (autonomo_instrumentos_min >= 0),
  simulador_min integer not null default 0 check (simulador_min >= 0),
  escuela_doble_comando_min integer not null default 0 check (escuela_doble_comando_min >= 0),
  escuela_solo_min integer not null default 0 check (escuela_solo_min >= 0),
  escuela_noche_min integer not null default 0 check (escuela_noche_min >= 0),
  escuela_instrumentos_sim_min integer not null default 0
    check (escuela_instrumentos_sim_min >= 0),
  tiempo_total_min integer not null default 0 check (tiempo_total_min >= 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- Quién y cuándo, y auditoría: los mismos disparadores que las demás tablas.
create trigger fijar_metadatos before insert or update on public.horas_previas_tripulante
  for each row execute function privado.fijar_metadatos();
create trigger registrar_auditoria after insert or update or delete
  on public.horas_previas_tripulante
  for each row execute function privado.registrar_auditoria();

alter table public.horas_previas_tripulante enable row level security;
revoke all on table public.horas_previas_tripulante from anon, authenticated;
grant select, insert, update, delete on public.horas_previas_tripulante to authenticated;

-- Director y admin: todo. El tripulante ve las suyas (Mis Datos) y no las cambia.
create policy horas_previas_tripulante_select_director on public.horas_previas_tripulante
  for select to authenticated
  using ((select privado.es_director()));
create policy horas_previas_tripulante_select_propio on public.horas_previas_tripulante
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy horas_previas_tripulante_insert_director on public.horas_previas_tripulante
  for insert to authenticated
  with check ((select privado.es_director()));
create policy horas_previas_tripulante_update_director on public.horas_previas_tripulante
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy horas_previas_tripulante_delete_director on public.horas_previas_tripulante
  for delete to authenticated
  using ((select privado.es_director()));

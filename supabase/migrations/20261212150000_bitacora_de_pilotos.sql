-- Fase 9.3a — Bitácora de horas de pilotos (ADR-0019) y referencia horaria de cada vuelo (ADR-0020).
-- Agrega: columnas nuevas en aeronaves (todas opcionales), la referencia horaria de cada vuelo
-- (COL o UTC), una tabla con las horas de la última bitácora en papel de cada tripulante, una tabla
-- con las sesiones de simulador y su bucket de certificados. No borra ni cambia columnas existentes.
-- Única modificación de algo existente (aprobada por Darío el 12-dic-2026): las tres restricciones
-- de public.adjuntos se reemplazan para aceptar un cuarto dueño (la sesión de simulador); los tres
-- casos que ya existían quedan exactamente iguales.
--
-- Pendiente de aprobación de Darío: primero `supabase db push --dry-run`, después aplicar.

-- 1. Características del avión para la bitácora (MARCA, CLASE, TIPO, MARCA MOTOR y H.P.).
--    Ejemplos de Darío: Navajo = Piper / Bimo / PA31; Caravan = Cessna / Mono / C208 / motor PT6A.
--    La app muestra marca_motor como «Motor». Las editan director y admin (política actual
--    aeronaves_update_director, sin cambios).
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

-- 3. Horas de la última bitácora del tripulante: lo que trae su bitácora en papel hasta su fecha
--    (fecha_corte), por columna de la bitácora, y el tiempo total tal como aparece en ella. Todas
--    opcionales (0 por defecto). Los vuelos y sesiones de la app en esa fecha o antes no se suman
--    en la bitácora: ya están en estas horas.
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

-- 4. Sesiones de simulador (Fase 9.3a, ADR-0019). Van en la bitácora en su propio renglón (columna
--    SIMULADOR · ENTRENADOR) y NO cuentan en horas de vuelo, control de horas, alertas, fatiga,
--    indicadores ni certificados de horas. El certificado de la sesión es obligatorio: lo exige la
--    app (se sube al crear) y se guarda en public.adjuntos con el bucket simulador-certificados.
--    Mismos permisos que los vuelos: el piloto ve y reporta las suyas; director y admin todo.
--    on delete restrict, igual que los vuelos: no se borra un tripulante con sesiones.
create table public.sesiones_simulador (
  id uuid primary key default gen_random_uuid(),
  tripulante_id uuid not null references public.tripulantes (id) on delete restrict,
  fecha date not null,
  tiempo_min integer not null check (tiempo_min > 0),
  equipo text not null check (btrim(equipo) <> '' and char_length(equipo) <= 30),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create index sesiones_simulador_tripulante_fecha_idx
  on public.sesiones_simulador (tripulante_id, fecha);

create trigger fijar_metadatos before insert or update on public.sesiones_simulador
  for each row execute function privado.fijar_metadatos();
create trigger registrar_auditoria after insert or update or delete on public.sesiones_simulador
  for each row execute function privado.registrar_auditoria();

alter table public.sesiones_simulador enable row level security;
revoke all on table public.sesiones_simulador from anon, authenticated;
grant select, insert, update, delete on public.sesiones_simulador to authenticated;

create policy sesiones_simulador_select_director on public.sesiones_simulador
  for select to authenticated
  using ((select privado.es_director()));
create policy sesiones_simulador_select_propio on public.sesiones_simulador
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy sesiones_simulador_insert_director on public.sesiones_simulador
  for insert to authenticated
  with check ((select privado.es_director()));
create policy sesiones_simulador_insert_piloto on public.sesiones_simulador
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and tripulante_id = (select privado.tripulante_actual())
  );
create policy sesiones_simulador_update_director on public.sesiones_simulador
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy sesiones_simulador_delete_director on public.sesiones_simulador
  for delete to authenticated
  using ((select privado.es_director()));

-- ¿La sesión es del tripulante actual? Igual que privado.vuelo_es_propio: recibe texto para
-- usarla también con la carpeta de Storage (storage.foldername).
create or replace function privado.sesion_simulador_es_propia(p_sesion_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.sesiones_simulador s
    where s.id::text = p_sesion_id
      and s.tripulante_id = privado.tripulante_actual()
  )
$$;

revoke execute on function privado.sesion_simulador_es_propia(text) from public;
grant execute on function privado.sesion_simulador_es_propia(text) to authenticated;

-- 5. Certificados del simulador en public.adjuntos: columna nueva del dueño (borrar la sesión
--    borra la fila del adjunto, como los demás dueños) y las tres restricciones con el cuarto
--    caso. Se quitan sin «if exists»: si un nombre no coincide, la migración falla entera y no
--    deja nada a medias. adjuntos_bucket_check es el nombre que PostgreSQL le dio al check de la
--    columna bucket del esquema inicial (no se cambió en ninguna migración posterior).
alter table public.adjuntos
  add column sesion_simulador_id uuid
    references public.sesiones_simulador (id) on delete cascade;

create index adjuntos_sesion_simulador_idx on public.adjuntos (sesion_simulador_id);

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
      'simulador-certificados'
    )
  ),
  add constraint adjuntos_un_dueno
    check (num_nonnulls(vuelo_id, servicio_id, certificado_id, sesion_simulador_id) = 1),
  add constraint adjuntos_bucket_y_ruta_coherentes check (
    (vuelo_id is not null and bucket = 'vuelos-adjuntos'
      and ruta like vuelo_id::text || '/%')
    or (servicio_id is not null and bucket = 'mantenimiento-adjuntos'
      and ruta like servicio_id::text || '/%')
    or (certificado_id is not null and bucket = 'tripulacion-certificados'
      and ruta like certificado_id::text || '/%')
    or (sesion_simulador_id is not null and bucket = 'simulador-certificados'
      and ruta like sesion_simulador_id::text || '/%')
  );

-- El tripulante ve y sube los certificados de sus sesiones. Políticas nuevas (permisivas, se suman
-- a las actuales, que no cambian): director y admin ya lo pueden todo con las actuales.
create policy adjuntos_select_simulador_propio on public.adjuntos
  for select to authenticated
  using (
    sesion_simulador_id is not null
    and privado.sesion_simulador_es_propia(sesion_simulador_id::text)
  );
create policy adjuntos_insert_simulador_piloto on public.adjuntos
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and sesion_simulador_id is not null
    and privado.sesion_simulador_es_propia(sesion_simulador_id::text)
  );

-- 6. Bucket privado simulador-certificados: <sesion_simulador_id>/<archivo>. Mismos límites que los
--    demás buckets de archivos (10 MB; PDF, JPG o PNG) y mismas reglas que vuelos-adjuntos: el
--    director todo; el piloto descarga y sube los de sus sesiones (sin upsert: no tiene update).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'simulador-certificados',
  'simulador-certificados',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
);

create policy simulador_certificados_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'simulador-certificados'
    and (
      (select privado.es_director())
      or privado.sesion_simulador_es_propia((storage.foldername(name))[1])
    )
  );
create policy simulador_certificados_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'simulador-certificados'
    and (
      (select privado.es_director())
      or (
        (select privado.es_piloto())
        and privado.sesion_simulador_es_propia((storage.foldername(name))[1])
      )
    )
  );
create policy simulador_certificados_update on storage.objects
  for update to authenticated
  using (bucket_id = 'simulador-certificados' and (select privado.es_director()))
  with check (bucket_id = 'simulador-certificados' and (select privado.es_director()));
create policy simulador_certificados_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'simulador-certificados' and (select privado.es_director()));

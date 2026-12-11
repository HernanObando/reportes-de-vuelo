-- =============================================================================
-- Migración — Archivo de documentos antiguos fuera de la app (Fase 9.2c, ADR-0018)
--
-- Agrega (no cambia ni borra nada de lo que ya existe):
--   1. `paquetes_de_documentos`: cada ZIP mensual descargado (mes, archivos que contiene, tamaño).
--   2. `adjuntos_archivados`: queda constancia, en el vuelo, servicio o certificado, de cada
--      documento que se sacó de la app («documento archivado fuera de la app»).
--   3. `archivar_documentos(p_paquete)`: SOLO el admin y solo sobre un paquete que él mismo
--      descargó. En una transacción registra la constancia y borra las filas de `adjuntos`;
--      devuelve las rutas para que la app borre los archivos con la API de Storage.
--   4. `uso_de_almacenamiento()`: archivos y bytes por bucket (director y admin).
-- Nada se ejecuta solo: no hay tareas programadas.
-- =============================================================================

-- 1. Paquetes descargados ---------------------------------------------------------------------

create table public.paquetes_de_documentos (
  id uuid primary key default gen_random_uuid(),
  mes text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  nombre_archivo text not null check (btrim(nombre_archivo) <> ''),
  adjunto_ids uuid[] not null check (cardinality(adjunto_ids) > 0),
  bytes bigint not null check (bytes >= 0),
  aplicado_en timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create trigger fijar_metadatos before insert or update on public.paquetes_de_documentos
  for each row execute function privado.fijar_metadatos();
create trigger registrar_auditoria after insert or update or delete on public.paquetes_de_documentos
  for each row execute function privado.registrar_auditoria();

alter table public.paquetes_de_documentos enable row level security;
revoke all on table public.paquetes_de_documentos from anon, authenticated;
-- Sin delete: la lista de paquetes se conserva.
grant select, insert, update on public.paquetes_de_documentos to authenticated;

create policy paquetes_de_documentos_select_director on public.paquetes_de_documentos
  for select to authenticated
  using ((select privado.es_director()));
create policy paquetes_de_documentos_insert_director on public.paquetes_de_documentos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy paquetes_de_documentos_update_admin on public.paquetes_de_documentos
  for update to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));

-- 2. Constancia de los documentos archivados --------------------------------------------------

create table public.adjuntos_archivados (
  id uuid primary key default gen_random_uuid(),
  vuelo_id uuid references public.vuelos (id) on delete cascade,
  servicio_id uuid references public.servicios_mantenimiento (id) on delete cascade,
  certificado_id uuid references public.tripulante_certificados (id) on delete cascade,
  paquete_id uuid not null references public.paquetes_de_documentos (id),
  nombre_archivo text not null,
  tamano_bytes bigint check (tamano_bytes >= 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint adjuntos_archivados_un_dueno
    check (num_nonnulls(vuelo_id, servicio_id, certificado_id) = 1)
);

create index adjuntos_archivados_vuelo_idx on public.adjuntos_archivados (vuelo_id);
create index adjuntos_archivados_servicio_idx on public.adjuntos_archivados (servicio_id);
create index adjuntos_archivados_certificado_idx on public.adjuntos_archivados (certificado_id);

create trigger fijar_metadatos before insert or update on public.adjuntos_archivados
  for each row execute function privado.fijar_metadatos();
create trigger registrar_auditoria after insert or update or delete on public.adjuntos_archivados
  for each row execute function privado.registrar_auditoria();

alter table public.adjuntos_archivados enable row level security;
revoke all on table public.adjuntos_archivados from anon, authenticated;
grant select, insert on public.adjuntos_archivados to authenticated;

-- Las mismas personas que veían el documento ven su constancia.
create policy adjuntos_archivados_select_director on public.adjuntos_archivados
  for select to authenticated
  using ((select privado.es_director()));
create policy adjuntos_archivados_select_propio on public.adjuntos_archivados
  for select to authenticated
  using (
    (vuelo_id is not null and privado.vuelo_es_propio(vuelo_id::text))
    or (certificado_id is not null and privado.certificado_es_propio(certificado_id::text))
  );
create policy adjuntos_archivados_insert_admin on public.adjuntos_archivados
  for insert to authenticated
  with check ((select privado.es_admin()));

-- 3. Archivar (solo admin) --------------------------------------------------------------------
-- Aunque el paquete liste otros ids, solo salen los documentos que: son del mes del paquete,
-- ese mes tiene más de 12 meses (hora de Colombia) y, si son de un certificado, ya hay otro
-- certificado más nuevo del mismo tipo para esa persona (el vigente nunca se archiva).

create or replace function privado.archivar_documentos(p_paquete uuid)
returns table (bucket text, ruta text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_paquete public.paquetes_de_documentos;
  v_corte date;
begin
  if not (select privado.es_admin()) then
    raise exception 'Solo el administrador puede archivar documentos' using errcode = '42501';
  end if;

  select p.* into v_paquete
  from public.paquetes_de_documentos p
  where p.id = p_paquete and p.created_by = (select auth.uid()) and p.aplicado_en is null
  for update;
  if not found then
    raise exception 'Descarga el paquete de ese mes antes de archivar' using errcode = 'P0002';
  end if;

  v_corte := date_trunc(
    'month', (now() at time zone 'America/Bogota')::date - interval '12 months'
  )::date;

  return query
  with elegibles as (
    select a.id, a.vuelo_id, a.servicio_id, a.certificado_id, a.nombre_archivo, a.tamano_bytes
    from public.adjuntos a
    left join public.vuelos vu on vu.id = a.vuelo_id
    left join public.servicios_mantenimiento s on s.id = a.servicio_id
    left join public.tripulante_certificados c on c.id = a.certificado_id
    where a.id = any (v_paquete.adjunto_ids)
      and coalesce(vu.fecha, s.fecha, c.fecha) < v_corte
      and to_char(coalesce(vu.fecha, s.fecha, c.fecha), 'YYYY-MM') = v_paquete.mes
      and (
        a.certificado_id is null
        or exists (
          select 1 from public.tripulante_certificados n
          where n.tripulante_id = c.tripulante_id
            and n.tipo = c.tipo
            and coalesce(n.equipo, '') = coalesce(c.equipo, '')
            and coalesce(n.nombre_curso, '') = coalesce(c.nombre_curso, '')
            and n.fecha > c.fecha
        )
      )
  ),
  constancias as (
    insert into public.adjuntos_archivados
      (vuelo_id, servicio_id, certificado_id, paquete_id, nombre_archivo, tamano_bytes)
    select e.vuelo_id, e.servicio_id, e.certificado_id, v_paquete.id, e.nombre_archivo, e.tamano_bytes
    from elegibles e
  ),
  borrados as (
    delete from public.adjuntos a using elegibles e
    where a.id = e.id
    returning a.bucket, a.ruta
  )
  select b.bucket, b.ruta from borrados b;

  update public.paquetes_de_documentos p set aplicado_en = now() where p.id = v_paquete.id;
end;
$$;

-- 4. Espacio usado en Storage -----------------------------------------------------------------
-- Security definer porque el director no puede listar el bucket de respaldos: solo devuelve
-- totales por bucket, nunca nombres de archivos.

create or replace function privado.uso_de_almacenamiento()
returns table (bucket text, archivos bigint, bytes bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select privado.es_director()) then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return query
  select o.bucket_id::text, count(*), coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  from storage.objects o
  group by o.bucket_id;
end;
$$;

-- Funciones expuestas a la app -----------------------------------------------------------------

create or replace function public.archivar_documentos(p_paquete uuid)
returns table (bucket text, ruta text)
language sql
security invoker
set search_path = ''
as $$ select * from privado.archivar_documentos(p_paquete) $$;

create or replace function public.uso_de_almacenamiento()
returns table (bucket text, archivos bigint, bytes bigint)
language sql
stable
security invoker
set search_path = ''
as $$ select * from privado.uso_de_almacenamiento() $$;

revoke execute on function
  privado.archivar_documentos(uuid),
  privado.uso_de_almacenamiento(),
  public.archivar_documentos(uuid),
  public.uso_de_almacenamiento()
from public, anon;
grant execute on function
  privado.archivar_documentos(uuid),
  privado.uso_de_almacenamiento(),
  public.archivar_documentos(uuid),
  public.uso_de_almacenamiento()
to authenticated;

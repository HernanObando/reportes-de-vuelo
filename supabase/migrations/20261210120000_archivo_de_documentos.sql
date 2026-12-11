-- =============================================================================
-- Archivo de documentos antiguos fuera de la app (Fases 9.2c y 9.2d, ADR-0018)
--
-- PENDIENTE DE PRUEBA: Duvan la prueba en el entorno de prueba antes de aplicarla a la base real.
-- La rama fase-9.2d-retencion no se une a main hasta entonces.
--
-- Agrega (no cambia ni borra nada de lo que ya existe):
--   1. `privado.meses_de_conservacion()`: el plazo, en UN solo lugar.
--   2. `paquetes_de_documentos`: cada ZIP mensual descargado (mes, ids que contiene, tamaño).
--   3. `adjuntos_archivados`: constancia, en el vuelo, servicio o certificado, de cada documento
--      que se sacó de la app («documento archivado fuera de la app»).
--   4. `privado.documentos_archivables(p_mes)`: LA regla de qué se puede archivar. La app la usa para
--      armar el ZIP y `archivar_documentos` la usa para borrar: no puede haber dos reglas.
--   5. `archivar_documentos(p_paquete)`: director de operaciones o admin (es_director()), y solo
--      sobre un paquete que la misma persona descargó.
--      En una transacción registra las constancias y borra las filas de `adjuntos`; devuelve las rutas
--      para que la app borre los archivos con la API de Storage. Si algo no cuadra, lanza un error y
--      no queda nada a medias.
--   6. `uso_de_almacenamiento()`: archivos y bytes por bucket (director y admin).
--   7. `retencion_pospuesta`: «Mantener por ahora» de la alerta de un mes, hasta una fecha (director
--      y admin).
-- Nada se ejecuta solo: no hay tareas programadas.
--
-- Decisión de Darío (10-dic-2026): el DIRECTOR DE OPERACIONES es el responsable de conservar los
-- registros. Archivar es de director y admin: privado.es_director() ya incluye al admin. El piloto no.
--
-- Las tres tablas nuevas están en TABLAS_DEL_RESPALDO (src/domain/respaldos.ts).
-- ANTES DE APLICARLA: probar este SQL en un entorno de prueba (ADR-0018). Solo se ha comprobado,
-- leyendo las migraciones, que coincide con las tablas, funciones y permisos que ya existen.
-- Después de aplicarla, regenerar src/lib/database.types.ts (las tablas y funciones nuevas se
-- escribieron a mano siguiendo este archivo).
-- =============================================================================

-- 1. Plazo de conservación (único lugar) ------------------------------------------------------

create or replace function privado.meses_de_conservacion()
returns integer
language sql
immutable
set search_path = ''
as $$ select 12 $$;
comment on function privado.meses_de_conservacion() is
  'Confirmado por Darío el 10-dic-2026: la norma exige mínimo 3 meses; se conservan 12 meses calendario';

-- 2. Paquetes descargados ---------------------------------------------------------------------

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
-- Director y admin crean paquetes y solo pueden marcar `aplicado_en`. Sin delete: la lista se conserva.
grant select, insert on public.paquetes_de_documentos to authenticated;
grant update (aplicado_en) on public.paquetes_de_documentos to authenticated;

create policy paquetes_de_documentos_select_director on public.paquetes_de_documentos
  for select to authenticated
  using ((select privado.es_director()));
create policy paquetes_de_documentos_insert_director on public.paquetes_de_documentos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy paquetes_de_documentos_update_director on public.paquetes_de_documentos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));

-- 3. Constancia de los documentos archivados --------------------------------------------------

create table public.adjuntos_archivados (
  id uuid primary key default gen_random_uuid(),
  vuelo_id uuid references public.vuelos (id) on delete cascade,
  servicio_id uuid references public.servicios_mantenimiento (id) on delete cascade,
  certificado_id uuid references public.tripulante_certificados (id) on delete cascade,
  paquete_id uuid not null references public.paquetes_de_documentos (id),
  -- Copia del nombre del paquete: el piloto ve la constancia de su vuelo, pero no la tabla de paquetes.
  paquete_nombre text not null,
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
create policy adjuntos_archivados_insert_director on public.adjuntos_archivados
  for insert to authenticated
  with check ((select privado.es_director()));

-- 4. La regla de qué se puede archivar --------------------------------------------------------
-- Adjuntos de un mes ("AAAA-MM") que ya se pueden archivar:
--   - el mes es más viejo que el plazo (privado.meses_de_conservacion(), hora de Colombia): se
--     archivan meses completos, así que un mes entra solo cuando todo él ya pasó el plazo;
--   - la fecha es la del vuelo, del servicio o del certificado;
--   - si es de un certificado, solo cuando hay otro MÁS NUEVO del mismo tipo, equipo y curso para
--     esa persona: el certificado vigente nunca se archiva (y uno sin fecha tampoco).
-- SECURITY INVOKER: lee `adjuntos` con la RLS de quien llama; además pide ser director o admin.

create or replace function privado.documentos_archivables(p_mes text)
returns table (
  adjunto_id uuid,
  bucket text,
  ruta text,
  nombre_archivo text,
  tamano_bytes bigint,
  vuelo_id uuid,
  servicio_id uuid,
  certificado_id uuid,
  fecha date
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_corte date;
begin
  if not (select privado.es_director()) then
    raise exception 'Solo el director de operaciones o el administrador pueden archivar documentos'
      using errcode = '42501';
  end if;
  if p_mes is null or p_mes !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Mes no válido' using errcode = '22023';
  end if;

  v_corte := date_trunc(
    'month',
    (now() at time zone 'America/Bogota')::date
      - make_interval(months => privado.meses_de_conservacion())
  )::date;

  return query
  select a.id, a.bucket, a.ruta, a.nombre_archivo, a.tamano_bytes,
         a.vuelo_id, a.servicio_id, a.certificado_id,
         coalesce(vu.fecha, s.fecha, c.fecha)
  from public.adjuntos a
  left join public.vuelos vu on vu.id = a.vuelo_id
  left join public.servicios_mantenimiento s on s.id = a.servicio_id
  left join public.tripulante_certificados c on c.id = a.certificado_id
  where coalesce(vu.fecha, s.fecha, c.fecha) < v_corte
    and to_char(coalesce(vu.fecha, s.fecha, c.fecha), 'YYYY-MM') = p_mes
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
  order by coalesce(vu.fecha, s.fecha, c.fecha), a.nombre_archivo, a.id;
end;
$$;

-- 5. Archivar (director y admin) --------------------------------------------------------------
-- Todo o nada: si algo no cuadra se lanza un error y se deshace la transacción completa.

create or replace function privado.archivar_documentos(p_paquete uuid)
returns table (bucket text, ruta text)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_paquete public.paquetes_de_documentos;
  v_ids uuid[];
  v_total integer;
  v_elegibles integer;
  v_constancias integer;
  v_rutas jsonb;
  v_borrados integer;
begin
  if not (select privado.es_director()) then
    raise exception 'Solo el director de operaciones o el administrador pueden archivar documentos'
      using errcode = '42501';
  end if;

  select p.* into v_paquete
  from public.paquetes_de_documentos p
  where p.id = p_paquete and p.created_by = (select auth.uid()) and p.aplicado_en is null
  for update;
  if not found then
    raise exception 'Descarga el paquete de ese mes antes de archivar' using errcode = 'P0002';
  end if;

  v_ids := v_paquete.adjunto_ids;
  v_total := cardinality(v_ids);

  select count(*) into v_elegibles
  from privado.documentos_archivables(v_paquete.mes) d
  where d.adjunto_id = any (v_ids);

  -- Paquete vacío: no hay nada que archivar (no se marca como aplicado).
  if v_elegibles = 0 then
    raise exception 'No hay documentos para archivar en ese mes' using errcode = 'P0002';
  end if;
  -- Coincidencia estricta: TODOS los ids del paquete deben seguir siendo elegibles hoy.
  if v_elegibles <> v_total then
    raise exception 'El paquete ya no coincide, descárgalo de nuevo' using errcode = 'P0001';
  end if;

  -- Primero las constancias (leen `adjuntos`) y después el borrado.
  insert into public.adjuntos_archivados
    (vuelo_id, servicio_id, certificado_id, paquete_id, paquete_nombre, nombre_archivo, tamano_bytes)
  select d.vuelo_id, d.servicio_id, d.certificado_id, v_paquete.id, v_paquete.nombre_archivo,
         d.nombre_archivo, d.tamano_bytes
  from privado.documentos_archivables(v_paquete.mes) d
  where d.adjunto_id = any (v_ids);
  get diagnostics v_constancias = row_count;

  with borrados as (
    delete from public.adjuntos a
    where a.id = any (v_ids)
    returning a.bucket, a.ruta
  )
  select coalesce(jsonb_agg(jsonb_build_object('bucket', b.bucket, 'ruta', b.ruta)), '[]'::jsonb)
  into v_rutas
  from borrados b;
  v_borrados := jsonb_array_length(v_rutas);

  if v_constancias <> v_total or v_borrados <> v_total then
    raise exception 'No se pudo archivar: constancias %, borrados %, esperados %',
      v_constancias, v_borrados, v_total using errcode = 'P0001';
  end if;

  update public.paquetes_de_documentos p set aplicado_en = now() where p.id = v_paquete.id;

  return query
  select r ->> 'bucket', r ->> 'ruta' from jsonb_array_elements(v_rutas) r;
end;
$$;

-- 6. Espacio usado en Storage -----------------------------------------------------------------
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

-- 7. «Mantener por ahora» (director y admin) --------------------------------------------------
-- La alerta del mes se oculta mientras `hasta` sea posterior a hoy (la app guarda el primer día
-- del mes siguiente). Una fila por mes: volver a posponer cambia `hasta`. Se puede borrar (la
-- limpieza de la prueba E2E lo necesita); borrarla vuelve a mostrar la alerta.

create table public.retencion_pospuesta (
  id uuid primary key default gen_random_uuid(),
  mes text not null unique check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  hasta date not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create trigger fijar_metadatos before insert or update on public.retencion_pospuesta
  for each row execute function privado.fijar_metadatos();
create trigger registrar_auditoria after insert or update or delete on public.retencion_pospuesta
  for each row execute function privado.registrar_auditoria();

alter table public.retencion_pospuesta enable row level security;
revoke all on table public.retencion_pospuesta from anon, authenticated;
grant select, insert, update, delete on public.retencion_pospuesta to authenticated;

create policy retencion_pospuesta_select_director on public.retencion_pospuesta
  for select to authenticated
  using ((select privado.es_director()));
create policy retencion_pospuesta_insert_director on public.retencion_pospuesta
  for insert to authenticated
  with check ((select privado.es_director()));
create policy retencion_pospuesta_update_director on public.retencion_pospuesta
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy retencion_pospuesta_delete_director on public.retencion_pospuesta
  for delete to authenticated
  using ((select privado.es_director()));

-- Funciones expuestas a la app -----------------------------------------------------------------
-- Como importar_libro: función en `privado` + envoltorio en `public` (security invoker). Todos los
-- usuarios con sesión tienen el permiso de ejecutar; quién puede usarlas lo decide la propia función
-- (documentos_archivables y archivar_documentos: director y admin; uso_de_almacenamiento: director y admin).

create or replace function public.documentos_archivables(p_mes text)
returns table (
  adjunto_id uuid,
  bucket text,
  ruta text,
  nombre_archivo text,
  tamano_bytes bigint,
  vuelo_id uuid,
  servicio_id uuid,
  certificado_id uuid,
  fecha date
)
language sql
stable
security invoker
set search_path = ''
as $$ select * from privado.documentos_archivables(p_mes) $$;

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
  privado.meses_de_conservacion(),
  privado.documentos_archivables(text),
  privado.archivar_documentos(uuid),
  privado.uso_de_almacenamiento(),
  public.documentos_archivables(text),
  public.archivar_documentos(uuid),
  public.uso_de_almacenamiento()
from public, anon;
grant execute on function
  privado.meses_de_conservacion(),
  privado.documentos_archivables(text),
  privado.archivar_documentos(uuid),
  privado.uso_de_almacenamiento(),
  public.documentos_archivables(text),
  public.archivar_documentos(uuid),
  public.uso_de_almacenamiento()
to authenticated;

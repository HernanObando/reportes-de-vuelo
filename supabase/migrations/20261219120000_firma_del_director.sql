-- Fase 9.3c — Firma del Director de operaciones (ADR-0022, decisiones de Darío del 19-dic-2026).
--
-- Agrega:
--   - privado.es_director_de_operaciones(): rol 'director' (el admin NO cuenta, a diferencia de
--     privado.es_director()).
--   - privado.contrasena_reciente(): el token de la sesión trae un inicio de sesión con contraseña
--     de hace 5 minutos o menos (dato «amr» de Supabase Auth). La app pide la contraseña y vuelve a
--     iniciar sesión justo antes de firmar; así la base también lo exige.
--   - privado.es_dueno_de_la_firma(): el usuario actual es quien subió la firma cargada.
--   - compania.firma_ruta, compania.firma_usuario_id y compania.firma_actualizada_en: dónde está la
--     imagen de la firma, quién la subió y cuándo. El dueño y la fecha los pone la base.
--   - Bucket PRIVADO «firmas»: cada director de operaciones lee y escribe solo su carpeta
--     (director/<su id>/), y solo con la contraseña puesta hace 5 minutos o menos. El admin y el
--     piloto no lo pueden leer.
--   - Tablas solicitudes_certificado (el piloto pide un certificado firmado) y documentos_firmados
--     (registro de cada documento que sale con la firma).
-- Cambia una cosa existente: public.compania, que hasta hoy solo escribía el admin, admite que el
-- director de operaciones cambie su nombre (director_operaciones) y su firma; un disparador impide
-- que el director cambie otra columna y que el admin cambie esas (decisión de Darío al pedir la
-- sección solo para el director (19-dic-2026)). La firma queda amarrada a quien la subió: solo esa
-- persona la usa, la reemplaza o la elimina; otro director sube la suya solo si no hay firma cargada.
--
-- La imagen de la firma no entra en los respaldos (los respaldos guardan solo datos de las tablas);
-- las tablas nuevas sí, por eso el admin puede leerlas (la app solo se las muestra al director).
--
-- Pendiente de aprobación de Darío: primero `supabase db push --dry-run`, después aplicar.

-- 1. Funciones de seguridad -----------------------------------------------------------------------

create or replace function privado.es_director_de_operaciones()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(privado.rol_actual() = 'director', false)
$$;

revoke execute on function privado.es_director_de_operaciones() from public;
grant execute on function privado.es_director_de_operaciones() to authenticated;

-- «amr» es una lista de métodos de autenticación con su hora Unix, por ejemplo
-- [{"method": "password", "timestamp": 1797701840}]. Volver a iniciar sesión con la contraseña
-- trae una hora nueva; renovar la sesión conserva la del último inicio (comprobado el 19-dic-2026).
create or replace function privado.contrasena_reciente()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from jsonb_array_elements(
      case
        when jsonb_typeof((select auth.jwt()) -> 'amr') = 'array' then (select auth.jwt()) -> 'amr'
        else '[]'::jsonb
      end
    ) as m (metodo)
    where m.metodo ->> 'method' = 'password'
      and jsonb_typeof(m.metodo -> 'timestamp') = 'number'
      and (m.metodo ->> 'timestamp')::numeric >= extract(epoch from now()) - 300
  )
$$;

revoke execute on function privado.contrasena_reciente() from public;
grant execute on function privado.contrasena_reciente() to authenticated;

-- 2. Nombre y firma del director en la configuración de la compañía -------------------------------

-- La imagen ya procesada (fondo transparente, sin márgenes) se guarda como
-- director/<id de quien la subió>/<uuid>.png; cada imagen nueva lleva otro nombre y la anterior se
-- borra. Si se borra la cuenta del dueño, firma_usuario_id queda en null y nadie puede usar ni
-- cambiar esa firma desde la app (se quita desde el panel de Supabase).
alter table public.compania
  add column firma_ruta text
    check (firma_ruta ~ (
      '^director/'
      || '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
      || '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$'
    )),
  add column firma_usuario_id uuid references auth.users (id) on delete set null,
  add column firma_actualizada_en timestamptz,
  add constraint compania_firma_en_la_carpeta_de_su_dueno check (
    firma_ruta is null
    or firma_usuario_id is null
    or split_part(firma_ruta, '/', 2) = firma_usuario_id::text
  );

-- El usuario actual es quien subió la firma cargada (firmar documentos y aprobar solicitudes).
create or replace function privado.es_dueno_de_la_firma()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.compania c
    where c.firma_ruta is not null
      and c.firma_usuario_id = (select auth.uid())
  )
$$;

revoke execute on function privado.es_dueno_de_la_firma() from public;
grant execute on function privado.es_dueno_de_la_firma() to authenticated;

create policy compania_update_director on public.compania
  for update to authenticated
  using ((select privado.es_director_de_operaciones()))
  with check ((select privado.es_director_de_operaciones()));

-- Quién cambia qué en compania. Sin usuario (SQL del panel de Supabase o migraciones) no se
-- restringe nada.
create or replace function privado.compania_cambios_permitidos()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  propias constant text[] := array[
    'director_operaciones', 'firma_ruta', 'firma_usuario_id', 'firma_actualizada_en',
    'updated_at', 'updated_by', 'created_at', 'created_by'
  ];
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if (select privado.es_director_de_operaciones()) then
    if tg_op = 'INSERT' then
      raise exception 'El director de operaciones no puede crear la configuración de la compañía.'
        using errcode = '42501';
    end if;
    if (to_jsonb(new) - propias) is distinct from (to_jsonb(old) - propias) then
      raise exception 'El director de operaciones solo puede cambiar su nombre y su firma.'
        using errcode = '42501';
    end if;
    if new.firma_ruta is distinct from old.firma_ruta then
      if not (select privado.contrasena_reciente()) then
        raise exception 'Para cambiar la firma hay que confirmar la contraseña.'
          using errcode = '42501';
      end if;
      -- Solo quien subió la firma la reemplaza o la elimina; otro director sube la suya solo si
      -- no hay firma cargada.
      if old.firma_ruta is not null
         and old.firma_usuario_id is distinct from (select auth.uid()) then
        raise exception 'La firma cargada pertenece a otro usuario: solo esa persona la puede cambiar.'
          using errcode = '42501';
      end if;
      if new.firma_ruta is not null
         and split_part(new.firma_ruta, '/', 2) <> (select auth.uid())::text then
        raise exception 'La firma va en la carpeta de quien la sube.'
          using errcode = '42501';
      end if;
      -- Quién la subió y cuándo los pone la base.
      if new.firma_ruta is null then
        new.firma_usuario_id := null;
        new.firma_actualizada_en := null;
      else
        new.firma_usuario_id := (select auth.uid());
        new.firma_actualizada_en := now();
      end if;
    else
      new.firma_usuario_id := old.firma_usuario_id;
      new.firma_actualizada_en := old.firma_actualizada_en;
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.director_operaciones is not null
       or new.firma_ruta is not null
       or new.firma_usuario_id is not null
       or new.firma_actualizada_en is not null then
      raise exception 'El nombre y la firma del director de operaciones solo los cambia el director.'
        using errcode = '42501';
    end if;
  elsif new.director_operaciones is distinct from old.director_operaciones
     or new.firma_ruta is distinct from old.firma_ruta
     or new.firma_usuario_id is distinct from old.firma_usuario_id
     or new.firma_actualizada_en is distinct from old.firma_actualizada_en then
    raise exception 'El nombre y la firma del director de operaciones solo los cambia el director.'
      using errcode = '42501';
  end if;
  return new;
end
$$;

revoke execute on function privado.compania_cambios_permitidos() from public;

create trigger compania_cambios_permitidos before insert or update on public.compania
  for each row execute function privado.compania_cambios_permitidos();

-- 3. Bucket privado «firmas» ----------------------------------------------------------------------
--    Solo PNG (la app sube la imagen ya procesada), máximo 2 MB. Cada director de operaciones solo
--    en su carpeta (director/<su id>/), y solo con la contraseña puesta hace 5 minutos o menos,
--    para leer, subir, reemplazar y borrar.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('firmas', 'firmas', false, 2097152, array['image/png']);

create policy firmas_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'firmas'
    and (storage.foldername(name))[1] = 'director'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (select privado.es_director_de_operaciones())
    and (select privado.contrasena_reciente())
  );
create policy firmas_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'firmas'
    and (storage.foldername(name))[1] = 'director'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (select privado.es_director_de_operaciones())
    and (select privado.contrasena_reciente())
  );
create policy firmas_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'firmas'
    and (storage.foldername(name))[1] = 'director'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (select privado.es_director_de_operaciones())
    and (select privado.contrasena_reciente())
  )
  with check (
    bucket_id = 'firmas'
    and (storage.foldername(name))[1] = 'director'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (select privado.es_director_de_operaciones())
    and (select privado.contrasena_reciente())
  );
create policy firmas_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'firmas'
    and (storage.foldername(name))[1] = 'director'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (select privado.es_director_de_operaciones())
    and (select privado.contrasena_reciente())
  );

-- 4. Solicitudes de certificado firmado -----------------------------------------------------------
--    El piloto (o copiloto) pide su certificado de horas firmado para un periodo, con un motivo
--    opcional. El director de operaciones dueño de la firma lo aprueba (genera el PDF firmado y lo
--    guarda como certificado del piloto, documento_id) o cualquier director de operaciones lo
--    rechaza con un motivo que el piloto ve.

create table public.solicitudes_certificado (
  id uuid primary key default gen_random_uuid(),
  tripulante_id uuid not null references public.tripulantes (id) on delete restrict,
  desde date not null,
  hasta date not null,
  motivo text check (btrim(motivo) <> '' and char_length(motivo) <= 300),
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'aprobada', 'rechazada')),
  motivo_rechazo text check (btrim(motivo_rechazo) <> '' and char_length(motivo_rechazo) <= 300),
  resuelta_en timestamptz,
  resuelta_por uuid references auth.users (id) on delete set null,
  resuelta_por_nombre text,
  documento_id uuid references public.documentos (id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,

  constraint solicitudes_certificado_periodo check (hasta >= desde),
  constraint solicitudes_certificado_estado_coherente check (
    (estado = 'pendiente' and resuelta_en is null and motivo_rechazo is null
      and documento_id is null)
    or (estado = 'rechazada' and resuelta_en is not null and motivo_rechazo is not null
      and documento_id is null)
    or (estado = 'aprobada' and resuelta_en is not null and motivo_rechazo is null)
  )
);

create index solicitudes_certificado_tripulante_idx
  on public.solicitudes_certificado (tripulante_id, created_at);
create index solicitudes_certificado_pendientes_idx
  on public.solicitudes_certificado (created_at) where estado = 'pendiente';

-- Al resolver: solo se pasa de «pendiente» a «aprobada» o «rechazada», sin cambiar el pedido;
-- quién y cuándo los pone la base. Aprobar exige la contraseña reciente, ser quien subió la firma
-- cargada y un documento que sea certificado de ese tripulante.
create or replace function privado.resolver_solicitud_certificado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.estado <> 'pendiente' then
    raise exception 'La solicitud ya fue resuelta.' using errcode = '42501';
  end if;
  if new.tripulante_id is distinct from old.tripulante_id
     or new.desde is distinct from old.desde
     or new.hasta is distinct from old.hasta
     or new.motivo is distinct from old.motivo then
    raise exception 'No se puede cambiar lo que pidió el tripulante.' using errcode = '42501';
  end if;
  if new.estado = 'pendiente' then
    raise exception 'La solicitud se aprueba o se rechaza.' using errcode = '22023';
  end if;
  if new.estado = 'aprobada' then
    if not (select privado.contrasena_reciente()) then
      raise exception 'Para aprobar hay que confirmar la contraseña.' using errcode = '42501';
    end if;
    if not (select privado.es_dueno_de_la_firma()) then
      raise exception 'Solo quien subió la firma cargada puede aprobar con ella.'
        using errcode = '42501';
    end if;
    if new.documento_id is null or not exists (
      select 1 from public.documentos d
      where d.id = new.documento_id
        and d.tripulante_solicitante_id = new.tripulante_id
    ) then
      raise exception 'Falta el certificado firmado del tripulante.' using errcode = '22023';
    end if;
  end if;
  new.resuelta_en := now();
  new.resuelta_por := (select auth.uid());
  new.resuelta_por_nombre := (
    select p.nombre from public.perfiles p where p.id = (select auth.uid())
  );
  return new;
end
$$;

revoke execute on function privado.resolver_solicitud_certificado() from public;

create trigger resolver_solicitud_certificado before update on public.solicitudes_certificado
  for each row execute function privado.resolver_solicitud_certificado();
create trigger fijar_metadatos before insert or update on public.solicitudes_certificado
  for each row execute function privado.fijar_metadatos();
create trigger registrar_auditoria after insert or update or delete
  on public.solicitudes_certificado
  for each row execute function privado.registrar_auditoria();

alter table public.solicitudes_certificado enable row level security;
revoke all on table public.solicitudes_certificado from anon, authenticated;
grant select, insert, update, delete on public.solicitudes_certificado to authenticated;

-- El piloto pide y ve las suyas. El director de operaciones ve todas y las resuelve. El admin las
-- lee (respaldos) y puede borrarlas (limpieza de datos de prueba); la app no se las muestra.
create policy solicitudes_certificado_select_propia on public.solicitudes_certificado
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy solicitudes_certificado_select_director on public.solicitudes_certificado
  for select to authenticated
  using ((select privado.es_director()));
create policy solicitudes_certificado_insert_piloto on public.solicitudes_certificado
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and tripulante_id = (select privado.tripulante_actual())
    and estado = 'pendiente'
  );
create policy solicitudes_certificado_update_director on public.solicitudes_certificado
  for update to authenticated
  using ((select privado.es_director_de_operaciones()))
  with check ((select privado.es_director_de_operaciones()));
create policy solicitudes_certificado_delete_admin on public.solicitudes_certificado
  for delete to authenticated
  using ((select privado.es_admin()));

-- 5. Registro de documentos firmados --------------------------------------------------------------
--    Una fila por documento que sale con la firma: qué, para quién, de qué periodo, cuándo y quién
--    firmó. Solo lectura en la app. Lo inserta el director de operaciones dueño de la firma al
--    firmar (con la contraseña reciente); quién y cuándo los pone la base. Nadie lo modifica; el
--    admin puede borrar filas (limpieza de datos de prueba) y la auditoría guarda lo borrado.

create table public.documentos_firmados (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in (
    'certificacion_horas',
    'estadistica_mensual',
    'horas_pilotos',
    'programacion_cumplida',
    'programacion_programada'
  )),
  formato text not null check (formato in ('pdf', 'excel')),
  para_quien text not null check (btrim(para_quien) <> '' and char_length(para_quien) <= 200),
  tripulante_id uuid,
  periodo_desde date not null,
  periodo_hasta date not null,
  nombre_archivo text not null check (btrim(nombre_archivo) <> ''),
  solicitud_id uuid references public.solicitudes_certificado (id) on delete set null,
  firmado_en timestamptz not null default now(),
  firmado_por uuid references auth.users (id) on delete set null,
  firmado_por_nombre text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,

  constraint documentos_firmados_periodo check (periodo_hasta >= periodo_desde)
);

create index documentos_firmados_firmado_en_idx on public.documentos_firmados (firmado_en);

create or replace function privado.registrar_firma()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.firmado_en := now();
  new.firmado_por := (select auth.uid());
  new.firmado_por_nombre := coalesce(
    (select p.nombre from public.perfiles p where p.id = (select auth.uid())),
    (select c.director_operaciones from public.compania c limit 1)
  );
  return new;
end
$$;

revoke execute on function privado.registrar_firma() from public;

create trigger registrar_firma before insert on public.documentos_firmados
  for each row execute function privado.registrar_firma();
create trigger fijar_metadatos before insert or update on public.documentos_firmados
  for each row execute function privado.fijar_metadatos();
create trigger registrar_auditoria after insert or update or delete on public.documentos_firmados
  for each row execute function privado.registrar_auditoria();

alter table public.documentos_firmados enable row level security;
revoke all on table public.documentos_firmados from anon, authenticated;
grant select, insert, delete on public.documentos_firmados to authenticated;

create policy documentos_firmados_select_director on public.documentos_firmados
  for select to authenticated
  using ((select privado.es_director()));
create policy documentos_firmados_insert_director on public.documentos_firmados
  for insert to authenticated
  with check (
    (select privado.es_director_de_operaciones())
    and (select privado.contrasena_reciente())
    and (select privado.es_dueno_de_la_firma())
  );
create policy documentos_firmados_delete_admin on public.documentos_firmados
  for delete to authenticated
  using ((select privado.es_admin()));

-- =============================================================================
-- Migración 0001 — Esquema inicial de Reportes de Vuelo (Supabase / PostgreSQL)
--
-- Creada con `npx supabase migration new esquema_inicial` (Fase 1.2) a partir de
-- supabase/migrations/BORRADOR_0001_esquema.sql ajustado a las decisiones de
-- docs/decisiones/ADR-0002-base-de-datos.md. Diseño: docs/diseno/esquema-bd.md.
--
-- Convenciones: snake_case en español, uuid como PK, horas en minutos enteros
-- (sufijo _min), fechas en America/Bogota (date / time / timestamptz).
-- =============================================================================


-- =============================================================================
-- 1. Esquema privado para funciones auxiliares (no se expone en la API)
-- =============================================================================

create schema if not exists privado;

revoke all on schema privado from public;
grant usage on schema privado to authenticated;


-- =============================================================================
-- 2. Trigger de metadatos: created_* / updated_* los fija el servidor
-- =============================================================================

create or replace function privado.fijar_metadatos()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := auth.uid();
  else
    -- No se permite reescribir quién y cuándo creó el registro.
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;


-- =============================================================================
-- 3. Tablas
-- =============================================================================

-- 3.1 Datos de la compañía (una sola fila) ← ajustes.cia
--     P1: los datos fijos de las plantillas son configurables. El nombre de la
--     empresa en las plantillas es compania.nombre (en el prototipo estaba fijo
--     en compHoras); la revisión y su fecha (compHead) tienen columnas propias,
--     con los valores del prototipo por defecto.
create table public.compania (
  id uuid primary key default gen_random_uuid(),
  unica boolean not null default true unique check (unica),
  nombre text not null check (btrim(nombre) <> ''),
  direccion text,
  web text,
  ciudad text,
  director_operaciones text,
  destinatario_estadistica text,
  revision_plantillas text not null default 'Rev. Original',
  fecha_revision_plantillas text not null default 'Abril de 2025',
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- 3.1b Aeropuertos (P2: lista editable) ← AIRPORTS del prototipo.
--      Es una lista de sugerencias, como el datalist del prototipo: vuelos.origen
--      y vuelos.destino no son clave foránea (se puede escribir cualquier OACI).
create table public.aeropuertos (
  id uuid primary key default gen_random_uuid(),
  codigo_oaci text not null unique check (codigo_oaci ~ '^[A-Z]{4}$'),
  descripcion text not null check (btrim(descripcion) <> ''),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- 3.2 Tripulantes ← crew
--     P9: los datos personales (documento, vinculación) solo los ven director y
--     admin. El piloto ve nombre y cargo de todos por la vista
--     tripulantes_directorio (sección 4).
create table public.tripulantes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (btrim(nombre) <> ''),
  cargo text not null check (cargo in ('piloto', 'copiloto', 'operador', 'despachador')),
  documento_identidad text,
  fecha_vinculacion date,
  activo boolean not null default true,
  id_legado text unique,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- 3.3 Perfiles de usuario (1 a 1 con auth.users) con rol
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text,
  rol text check (rol in ('piloto', 'director', 'admin')),
  tripulante_id uuid unique references public.tripulantes (id) on delete restrict,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  -- Un piloto siempre está vinculado a su ficha de tripulante.
  constraint perfiles_piloto_con_tripulante
    check (rol is distinct from 'piloto' or tripulante_id is not null)
);

-- 3.4 Licencias del tripulante ← crew.lics [{tipo, num}]
create table public.tripulante_licencias (
  id uuid primary key default gen_random_uuid(),
  tripulante_id uuid not null references public.tripulantes (id) on delete cascade,
  tipo text,
  numero text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint tripulante_licencias_no_vacia
    check (coalesce(btrim(tipo), '') <> '' or coalesce(btrim(numero), '') <> '')
);

create index tripulante_licencias_tripulante_idx on public.tripulante_licencias (tripulante_id);

-- 3.5 Certificado médico, chequeos y cursos del tripulante
--     ← crew.med, chq, tierra, sim, crm, dit, evac, mp, otros
--     vigencia_meses solo se guarda cuando el usuario la elige (médico y chequeo:
--     6 o 12; otros cursos: libre). Las vigencias fijas (simulador 6, CRM,
--     ditching, evacuación y mercancías peligrosas 24) viven en src/domain.
create table public.tripulante_certificados (
  id uuid primary key default gen_random_uuid(),
  tripulante_id uuid not null references public.tripulantes (id) on delete cascade,
  tipo text not null check (tipo in (
    'medico',
    'chequeo_vuelo',
    'curso_tierra',
    'simulador',
    'crm',
    'ditching',
    'evacuacion',
    'mercancias_peligrosas',
    'otro_curso'
  )),
  fecha date,
  vigencia_meses smallint check (vigencia_meses > 0),
  equipo text,
  posicion text,
  nombre_curso text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint tripulante_certificados_vigencia check (
    case tipo
      when 'medico' then vigencia_meses is not null and vigencia_meses in (6, 12)
      when 'chequeo_vuelo' then vigencia_meses is not null and vigencia_meses in (6, 12)
      when 'otro_curso' then true
      else vigencia_meses is null
    end
  ),
  constraint tripulante_certificados_equipo
    check (equipo is null or tipo in ('chequeo_vuelo', 'curso_tierra', 'simulador')),
  constraint tripulante_certificados_posicion
    check (posicion is null or tipo = 'chequeo_vuelo'),
  constraint tripulante_certificados_nombre_curso
    check (nombre_curso is null or tipo = 'otro_curso')
);

create index tripulante_certificados_tripulante_idx on public.tripulante_certificados (tripulante_id);

-- 3.6 Aeronaves ← aircraft
--     Horas en minutos enteros: minutos = round(horas_decimales * 60).
create table public.aeronaves (
  id uuid primary key default gen_random_uuid(),
  matricula text not null unique
    check (matricula <> '' and matricula = upper(btrim(matricula))),
  modelo text,
  intervalo_servicio_min integer not null check (intervalo_servicio_min in (3000, 6000)),
  horas_iniciales_min integer not null default 0 check (horas_iniciales_min >= 0),
  servicio_base_min integer not null default 0 check (servicio_base_min >= 0),
  activa boolean not null default true,
  id_legado text unique,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- 3.7 Servicios de mantenimiento ← aircraft.servicios [{id, fecha, horas, nota, docs}]
create table public.servicios_mantenimiento (
  id uuid primary key default gen_random_uuid(),
  aeronave_id uuid not null references public.aeronaves (id) on delete cascade,
  fecha date not null,
  horas_aeronave_min integer not null check (horas_aeronave_min >= 0),
  notas text,
  id_legado text unique,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create index servicios_mantenimiento_aeronave_idx on public.servicios_mantenimiento (aeronave_id);

-- 3.8 Vuelos ← flights
--     Los vuelos importados de Excel (fuente_importacion no nula) pueden venir sin
--     horas y no se les exigen las coherencias de tiempos, igual que en el prototipo.
create table public.vuelos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null,
  aeronave_id uuid not null references public.aeronaves (id) on delete restrict,
  piloto_id uuid not null references public.tripulantes (id) on delete restrict,
  copiloto_id uuid references public.tripulantes (id) on delete restrict,
  origen text not null check (origen ~ '^[A-Z]{4}$'),
  destino text not null check (destino ~ '^[A-Z]{4}$'),
  hora_encendido time,
  hora_apagado time,
  hora_despegue time,
  hora_aterrizaje time,
  tiempo_total_min integer not null default 0 check (tiempo_total_min >= 0),
  tiempo_vuelo_min integer not null default 0 check (tiempo_vuelo_min >= 0),
  tiempo_visual_min integer check (tiempo_visual_min >= 0),
  tiempo_instrumentos_min integer check (tiempo_instrumentos_min >= 0),
  tipo_vuelo text check (tipo_vuelo in ('ferry', 'survey', 'test_flight', 'entrenamiento', 'otro')),
  tipo_vuelo_otro text,
  numero_hoja text,
  operador text,
  combustible_tipo text check (combustible_tipo in ('jet_a1', 'avgas')),
  combustible_tanqueado numeric check (combustible_tanqueado >= 0),
  combustible_tanqueado_unidad text check (combustible_tanqueado_unidad in ('lb', 'gal')),
  combustible_total numeric check (combustible_total >= 0),
  combustible_total_unidad text check (combustible_total_unidad in ('lb', 'gal')),
  combustible_remanente numeric check (combustible_remanente >= 0),
  combustible_remanente_unidad text check (combustible_remanente_unidad in ('lb', 'gal')),
  observaciones text check (char_length(observaciones) <= 2000),
  fuente_importacion text,
  numero_vuelo_importado text,
  id_legado text unique,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,

  constraint vuelos_piloto_distinto_copiloto
    check (copiloto_id is null or copiloto_id <> piloto_id),
  constraint vuelos_horas_obligatorias check (
    fuente_importacion is not null
    or (hora_encendido is not null and hora_apagado is not null
        and hora_despegue is not null and hora_aterrizaje is not null)
  ),
  -- Duración = fin - inicio; si es negativa suma 1440 (cruce de medianoche).
  constraint vuelos_tiempo_total_coherente check (
    fuente_importacion is not null
    or tiempo_total_min =
      (((extract(epoch from (hora_apagado - hora_encendido)) / 60)::integer + 1440) % 1440)
  ),
  constraint vuelos_tiempo_vuelo_coherente check (
    fuente_importacion is not null
    or tiempo_vuelo_min =
      (((extract(epoch from (hora_aterrizaje - hora_despegue)) / 60)::integer + 1440) % 1440)
  ),
  constraint vuelos_vuelo_no_supera_total
    check (fuente_importacion is not null or tiempo_vuelo_min <= tiempo_total_min),
  constraint vuelos_condiciones_no_superan_total
    check (coalesce(tiempo_visual_min, 0) + coalesce(tiempo_instrumentos_min, 0) <= tiempo_total_min),
  constraint vuelos_tipo_otro
    check (tipo_vuelo_otro is null or tipo_vuelo = 'otro'),
  constraint vuelos_combustible_valor_con_unidad check (
    (combustible_tanqueado is null) = (combustible_tanqueado_unidad is null)
    and (combustible_total is null) = (combustible_total_unidad is null)
    and (combustible_remanente is null) = (combustible_remanente_unidad is null)
  ),
  constraint vuelos_combustible_con_tipo check (
    combustible_tipo is not null
    or (combustible_tanqueado is null and combustible_total is null and combustible_remanente is null)
  )
  -- Remanente <= total y tanqueado <= total requieren convertir unidades con la
  -- densidad (Jet A1 6.7 lb/gal, AVGAS 6 lb/gal): se validan en src/domain.
);

create index vuelos_fecha_idx on public.vuelos (fecha);
create index vuelos_aeronave_idx on public.vuelos (aeronave_id);
create index vuelos_piloto_idx on public.vuelos (piloto_id);
create index vuelos_copiloto_idx on public.vuelos (copiloto_id);
-- Evita importar dos veces el mismo vuelo (clave del prototipo cv_<matrícula>_<vn>).
create unique index vuelos_importado_unico
  on public.vuelos (aeronave_id, numero_vuelo_importado)
  where numero_vuelo_importado is not null;

-- 3.9 Adjuntos (metadatos de archivos en Storage) ← docs [{nombre, url}] de
--     vuelos, servicios y certificados. La primera carpeta de la ruta es el id
--     del registro dueño.
create table public.adjuntos (
  id uuid primary key default gen_random_uuid(),
  vuelo_id uuid references public.vuelos (id) on delete cascade,
  servicio_id uuid references public.servicios_mantenimiento (id) on delete cascade,
  certificado_id uuid references public.tripulante_certificados (id) on delete cascade,
  bucket text not null
    check (bucket in ('vuelos-adjuntos', 'mantenimiento-adjuntos', 'tripulacion-certificados')),
  ruta text not null,
  nombre_archivo text not null check (btrim(nombre_archivo) <> ''),
  tipo_mime text,
  tamano_bytes bigint check (tamano_bytes >= 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint adjuntos_un_dueno
    check (num_nonnulls(vuelo_id, servicio_id, certificado_id) = 1),
  constraint adjuntos_bucket_y_ruta_coherentes check (
    (vuelo_id is not null and bucket = 'vuelos-adjuntos'
      and ruta like vuelo_id::text || '/%')
    or (servicio_id is not null and bucket = 'mantenimiento-adjuntos'
      and ruta like servicio_id::text || '/%')
    or (certificado_id is not null and bucket = 'tripulacion-certificados'
      and ruta like certificado_id::text || '/%')
  ),
  constraint adjuntos_ruta_unica unique (bucket, ruta)
);

create index adjuntos_vuelo_idx on public.adjuntos (vuelo_id);
create index adjuntos_servicio_idx on public.adjuntos (servicio_id);
create index adjuntos_certificado_idx on public.adjuntos (certificado_id);

-- 3.10 Programación por tripulante y día ← schedule (programada y cumplida)
--      estado_cumplido = ajuste manual de la programación cumplida. La cumplida
--      efectiva (manual > día con vuelo > programado) se calcula en src/domain.
--      P12: el estado heredado VUELO/ESCUELA se convierte a 'vuelo' al migrar.
create table public.programacion_dias (
  id uuid primary key default gen_random_uuid(),
  tripulante_id uuid not null references public.tripulantes (id) on delete cascade,
  fecha date not null,
  estado_programado text check (estado_programado in (
    'vuelo', 'reserva', 'libre', 'simulador', 'escuela_tierra',
    'blanco', 'vacaciones', 'operaciones'
  )),
  estado_cumplido text check (estado_cumplido in (
    'vuelo', 'reserva', 'libre', 'simulador', 'escuela_tierra',
    'blanco', 'vacaciones', 'operaciones'
  )),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint programacion_dias_unico unique (tripulante_id, fecha),
  constraint programacion_dias_con_estado
    check (estado_programado is not null or estado_cumplido is not null)
);

-- 3.11 Horas importadas de Excel por tripulante y día ← hdia
create table public.horas_importadas (
  id uuid primary key default gen_random_uuid(),
  tripulante_id uuid not null references public.tripulantes (id) on delete cascade,
  fecha date not null,
  minutos integer not null check (minutos between 0 and 1440),
  fuente text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint horas_importadas_unico unique (tripulante_id, fecha)
);

-- 3.12 Reportes y estadísticas mensuales ← reportes (clave <YYYY-MM>)
--      periodo = primer día del mes. estadisticas = copia de statsMes al generar.
create table public.reportes_mensuales (
  id uuid primary key default gen_random_uuid(),
  periodo date not null unique check (extract(day from periodo) = 1),
  estadisticas jsonb not null,
  estadisticas_generadas_en timestamptz not null default now(),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- 3.13 Archivos PDF de cada reporte mensual (uno por tipo, como en el prototipo)
--      ← reportes.archivo/url, ctl*, hrs*, progCum*, carta*. Bucket 'reportes'.
create table public.reportes_mensuales_archivos (
  id uuid primary key default gen_random_uuid(),
  reporte_id uuid not null references public.reportes_mensuales (id) on delete cascade,
  tipo text not null check (tipo in (
    'reporte_aerocivil',
    'control_vuelos',
    'horas_tripulacion',
    'programacion_cumplida',
    'carta_estadistica'
  )),
  nombre_archivo text not null check (btrim(nombre_archivo) <> ''),
  ruta text not null unique check (ruta like 'mensuales/%'),
  generado_en timestamptz not null default now(),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint reportes_mensuales_archivos_unico unique (reporte_id, tipo)
);

-- 3.14 Biblioteca de documentos (certificaciones de horas, etc.) ← docs.
--      Bucket 'reportes', carpeta 'documentos/'.
create table public.documentos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (btrim(nombre) <> ''),
  categoria text not null check (btrim(categoria) <> ''),
  fecha date not null,
  ruta text not null unique check (ruta like 'documentos/%'),
  id_legado text unique,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- 3.15 Respaldos (archivo JSON en el bucket 'respaldos') ← backups
create table public.respaldos (
  id uuid primary key default gen_random_uuid(),
  fecha timestamptz not null default now(),
  nota text,
  ruta text not null unique,
  tamano_bytes bigint check (tamano_bytes >= 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

-- 3.16 Auditoría: cada insert/update/delete de las tablas anteriores.
--      usuario_id sin clave foránea para no perder el historial si se borra
--      el usuario.
create table public.auditoria (
  id uuid primary key default gen_random_uuid(),
  tabla text not null,
  registro_id uuid not null,
  operacion text not null check (operacion in ('INSERT', 'UPDATE', 'DELETE')),
  usuario_id uuid,
  fecha timestamptz not null default now(),
  datos_antes jsonb,
  datos_despues jsonb
);

create index auditoria_registro_idx on public.auditoria (tabla, registro_id);
create index auditoria_fecha_idx on public.auditoria (fecha);


-- =============================================================================
-- 4. Funciones auxiliares de seguridad (privado, security definer)
-- =============================================================================

-- Rol del usuario actual; null si no tiene perfil, no tiene rol o está inactivo.
create or replace function privado.rol_actual()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.rol
  from public.perfiles p
  where p.id = (select auth.uid())
    and p.activo
$$;

-- P5: admin incluye todo lo del director.
create or replace function privado.es_director()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(privado.rol_actual() in ('director', 'admin'), false)
$$;

create or replace function privado.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(privado.rol_actual() = 'admin', false)
$$;

create or replace function privado.es_piloto()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(privado.rol_actual() = 'piloto', false)
$$;

-- Tripulante vinculado al usuario actual (null si no tiene).
create or replace function privado.tripulante_actual()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.tripulante_id
  from public.perfiles p
  where p.id = (select auth.uid())
    and p.activo
$$;

-- ¿El usuario actual es piloto o copiloto de ese vuelo? Recibe texto porque
-- también se usa con la carpeta de Storage (storage.foldername).
create or replace function privado.vuelo_es_propio(p_vuelo_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.vuelos v
    where v.id::text = p_vuelo_id
      and privado.tripulante_actual() in (v.piloto_id, v.copiloto_id)
  )
$$;

-- ¿El certificado pertenece al tripulante del usuario actual?
create or replace function privado.certificado_es_propio(p_certificado_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tripulante_certificados c
    where c.id::text = p_certificado_id
      and c.tripulante_id = privado.tripulante_actual()
  )
$$;

-- P9: directorio de tripulantes sin datos personales (id, nombre, cargo, activo).
--     Devuelve filas solo a usuarios con rol.
create or replace function privado.directorio_tripulantes()
returns table (id uuid, nombre text, cargo text, activo boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.nombre, t.cargo, t.activo
  from public.tripulantes t
  where privado.rol_actual() is not null
$$;

-- P7: minutos de vuelo acumulados por aeronave (para el estado de
--     mantenimiento en solo lectura), sin dar acceso a los vuelos de otros.
--     Horas totales = aeronaves.horas_iniciales_min + minutos_vuelo (src/domain).
create or replace function privado.minutos_vuelo_por_aeronave()
returns table (aeronave_id uuid, minutos_vuelo bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, coalesce(sum(v.tiempo_vuelo_min), 0)::bigint
  from public.aeronaves a
  left join public.vuelos v on v.aeronave_id = a.id
  where privado.rol_actual() is not null
  group by a.id
$$;

revoke execute on all functions in schema privado from public;
grant execute on function
  privado.rol_actual(),
  privado.es_director(),
  privado.es_admin(),
  privado.es_piloto(),
  privado.tripulante_actual(),
  privado.vuelo_es_propio(text),
  privado.certificado_es_propio(text),
  privado.directorio_tripulantes(),
  privado.minutos_vuelo_por_aeronave()
to authenticated;

-- Vistas públicas sobre esas funciones. security_invoker = true (PostgreSQL 15+)
-- como recomienda Supabase; la seguridad la aplica la función.
create view public.tripulantes_directorio
with (security_invoker = true)
as select id, nombre, cargo, activo from privado.directorio_tripulantes();

create view public.aeronaves_minutos_vuelo
with (security_invoker = true)
as select aeronave_id, minutos_vuelo from privado.minutos_vuelo_por_aeronave();

revoke all on public.tripulantes_directorio from anon, authenticated;
revoke all on public.aeronaves_minutos_vuelo from anon, authenticated;
grant select on public.tripulantes_directorio to authenticated;
grant select on public.aeronaves_minutos_vuelo to authenticated;


-- =============================================================================
-- 5. Triggers
-- =============================================================================

-- 5.1 Auditoría
create or replace function privado.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.auditoria (tabla, registro_id, operacion, usuario_id, datos_antes, datos_despues)
  values (
    tg_table_name,
    case when tg_op = 'DELETE' then old.id else new.id end,
    tg_op,
    auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end;
$$;

-- 5.2 Perfil automático al crear un usuario en Auth (sin rol: sin acceso
--     hasta que un admin le asigne rol). 'nombre' viene en los metadatos del
--     usuario al invitarlo.
create or replace function privado.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre)
  values (new.id, new.raw_user_meta_data ->> 'nombre');
  return new;
end;
$$;

create trigger crear_perfil_al_crear_usuario
  after insert on auth.users
  for each row execute function privado.crear_perfil();

-- 5.3 syncProg (P10): al registrar o editar un vuelo, el día queda en VUELO en
--     la programación programada del piloto y del copiloto (si ya era VUELO no
--     se toca). No aplica a vuelos importados, igual que en el prototipo.
--     security definer porque el piloto no puede escribir en programacion_dias.
create or replace function privado.sincronizar_programacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tripulante uuid;
begin
  foreach v_tripulante in array array[new.piloto_id, new.copiloto_id] loop
    if v_tripulante is not null then
      insert into public.programacion_dias (tripulante_id, fecha, estado_programado)
      values (v_tripulante, new.fecha, 'vuelo')
      on conflict (tripulante_id, fecha) do update
        set estado_programado = 'vuelo'
        where public.programacion_dias.estado_programado is distinct from 'vuelo';
    end if;
  end loop;
  return null;
end;
$$;

create trigger sincronizar_programacion
  after insert or update of fecha, piloto_id, copiloto_id on public.vuelos
  for each row
  when (new.fuente_importacion is null)
  execute function privado.sincronizar_programacion();

-- 5.4 Registrar un servicio pone la base de servicio de la aeronave en las
--     horas registradas (prototipo: servicioBase = horas totales actuales).
create or replace function privado.actualizar_servicio_base()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.aeronaves
  set servicio_base_min = new.horas_aeronave_min
  where id = new.aeronave_id;
  return null;
end;
$$;

create trigger actualizar_servicio_base
  after insert on public.servicios_mantenimiento
  for each row execute function privado.actualizar_servicio_base();

-- 5.5 Metadatos, auditoría, RLS y sin acceso para anon en todas las tablas
do $$
declare
  t text;
begin
  foreach t in array array[
    'compania',
    'aeropuertos',
    'tripulantes',
    'perfiles',
    'tripulante_licencias',
    'tripulante_certificados',
    'aeronaves',
    'servicios_mantenimiento',
    'vuelos',
    'adjuntos',
    'programacion_dias',
    'horas_importadas',
    'reportes_mensuales',
    'reportes_mensuales_archivos',
    'documentos',
    'respaldos'
  ] loop
    execute format(
      'create trigger fijar_metadatos before insert or update on public.%I '
      'for each row execute function privado.fijar_metadatos()', t);
    execute format(
      'create trigger registrar_auditoria after insert or update or delete on public.%I '
      'for each row execute function privado.registrar_auditoria()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;

alter table public.auditoria enable row level security;
revoke all on table public.auditoria from anon, authenticated;

-- 5.6 Semilla de aeropuertos (P2): los 20 de AIRPORTS del prototipo, tal cual.
--     Nota: el prototipo trae 'SKGO' con la descripción 'Zipaquirá/Guaymaral SKGY'
--     (el código no coincide con el que aparece en la descripción); se copia sin
--     cambios y queda como pregunta para Darío.
insert into public.aeropuertos (codigo_oaci, descripcion)
values
  ('SKBO', 'El Dorado, Bogotá'),
  ('SKRG', 'José María Córdova, Rionegro'),
  ('SKCL', 'Alfonso Bonilla, Cali'),
  ('SKBQ', 'E. Cortissoz, Barranquilla'),
  ('SKCG', 'Rafael Núñez, Cartagena'),
  ('SKSM', 'Simón Bolívar, Santa Marta'),
  ('SKBU', 'Bucaramanga'),
  ('SKCC', 'Camilo Daza, Cúcuta'),
  ('SKPE', 'Matecaña, Pereira'),
  ('SKUC', 'Santiago Pérez, Arauca'),
  ('SKVV', 'Vanguardia, Villavicencio'),
  ('SKLT', 'Alfredo Vásquez, Leticia'),
  ('SKMD', 'Olaya Herrera, Medellín'),
  ('SKSP', 'San Andrés'),
  ('SKYP', 'Yopal'),
  ('SKNV', 'Benito Salas, Neiva'),
  ('SKPS', 'Pasto'),
  ('SKMR', 'Los Garzones, Montería'),
  ('SKUL', 'Santiago Vila, Girardot'),
  ('SKGO', 'Zipaquirá/Guaymaral SKGY');

-- 5.7 Permisos de tabla para la API. El proyecto tiene desactivado "Grant API
--     access to new tables automatically": authenticated no recibe permisos por
--     defecto. Se otorgan aquí solo las operaciones que alguna política RLS
--     permite; RLS sigue filtrando cada fila por rol. anon no recibe nada y
--     service_role tampoco (la app no la usa).
grant select, insert, update on public.compania to authenticated;
grant select, update on public.perfiles to authenticated;
grant select on public.auditoria to authenticated;
grant select, insert, update, delete on
  public.aeropuertos,
  public.tripulantes,
  public.tripulante_licencias,
  public.tripulante_certificados,
  public.aeronaves,
  public.servicios_mantenimiento,
  public.vuelos,
  public.adjuntos,
  public.programacion_dias,
  public.horas_importadas,
  public.reportes_mensuales,
  public.reportes_mensuales_archivos,
  public.documentos,
  public.respaldos
to authenticated;
-- Vistas tripulantes_directorio y aeronaves_minutos_vuelo: grant select en la sección 4.


-- [RLS-INICIO]
-- =============================================================================
-- 6. Políticas RLS (una por operación; todas "to authenticated")
--    Sin política = sin acceso. Las políticas permisivas se combinan con OR.
-- =============================================================================

-- 6.1 compania: todos los usuarios con rol leen; solo admin escribe.
create policy compania_select on public.compania
  for select to authenticated
  using ((select privado.rol_actual()) is not null);
create policy compania_insert_admin on public.compania
  for insert to authenticated
  with check ((select privado.es_admin()));
create policy compania_update_admin on public.compania
  for update to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));

-- 6.2 perfiles: cada uno ve el suyo; director ve todos; admin asigna roles.
--     Los perfiles los crea el trigger crear_perfil y se borran en cascada
--     al borrar el usuario de Auth: no hay políticas de insert ni delete.
create policy perfiles_select_propio on public.perfiles
  for select to authenticated
  using (id = (select auth.uid()));
create policy perfiles_select_director on public.perfiles
  for select to authenticated
  using ((select privado.es_director()));
create policy perfiles_update_admin on public.perfiles
  for update to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));

-- 6.2b aeropuertos: todos con rol leen; director (y admin) editan la lista.
create policy aeropuertos_select on public.aeropuertos
  for select to authenticated
  using ((select privado.rol_actual()) is not null);
create policy aeropuertos_insert_director on public.aeropuertos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy aeropuertos_update_director on public.aeropuertos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy aeropuertos_delete_director on public.aeropuertos
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.3 tripulantes (P9): director todo; cada tripulante ve su propia ficha.
--     El piloto ve nombre y cargo de los demás por la vista tripulantes_directorio.
create policy tripulantes_select_director on public.tripulantes
  for select to authenticated
  using ((select privado.es_director()));
create policy tripulantes_select_propio on public.tripulantes
  for select to authenticated
  using (id = (select privado.tripulante_actual()));
create policy tripulantes_insert_director on public.tripulantes
  for insert to authenticated
  with check ((select privado.es_director()));
create policy tripulantes_update_director on public.tripulantes
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy tripulantes_delete_director on public.tripulantes
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.4 tripulante_licencias: director todo; el tripulante ve las suyas.
create policy tripulante_licencias_select_director on public.tripulante_licencias
  for select to authenticated
  using ((select privado.es_director()));
create policy tripulante_licencias_select_propio on public.tripulante_licencias
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy tripulante_licencias_insert_director on public.tripulante_licencias
  for insert to authenticated
  with check ((select privado.es_director()));
create policy tripulante_licencias_update_director on public.tripulante_licencias
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy tripulante_licencias_delete_director on public.tripulante_licencias
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.5 tripulante_certificados: director todo; el tripulante ve los suyos.
create policy tripulante_certificados_select_director on public.tripulante_certificados
  for select to authenticated
  using ((select privado.es_director()));
create policy tripulante_certificados_select_propio on public.tripulante_certificados
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy tripulante_certificados_insert_director on public.tripulante_certificados
  for insert to authenticated
  with check ((select privado.es_director()));
create policy tripulante_certificados_update_director on public.tripulante_certificados
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy tripulante_certificados_delete_director on public.tripulante_certificados
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.6 aeronaves: todos con rol leen; director edita (Dirección OPS > Aeronaves);
--     admin da de alta y de baja (Configuración).
create policy aeronaves_select on public.aeronaves
  for select to authenticated
  using ((select privado.rol_actual()) is not null);
create policy aeronaves_insert_admin on public.aeronaves
  for insert to authenticated
  with check ((select privado.es_admin()));
create policy aeronaves_update_director on public.aeronaves
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy aeronaves_delete_admin on public.aeronaves
  for delete to authenticated
  using ((select privado.es_admin()));

-- 6.7 servicios_mantenimiento (P7): todos con rol leen (el piloto ve el estado
--     de mantenimiento en solo lectura); director escribe.
create policy servicios_mantenimiento_select on public.servicios_mantenimiento
  for select to authenticated
  using ((select privado.rol_actual()) is not null);
create policy servicios_mantenimiento_insert_director on public.servicios_mantenimiento
  for insert to authenticated
  with check ((select privado.es_director()));
create policy servicios_mantenimiento_update_director on public.servicios_mantenimiento
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy servicios_mantenimiento_delete_director on public.servicios_mantenimiento
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.8 vuelos: director todo; el piloto ve y registra vuelos donde es piloto o
--     copiloto (no importados). Editar y borrar: solo director (P8).
create policy vuelos_select_director on public.vuelos
  for select to authenticated
  using ((select privado.es_director()));
create policy vuelos_select_propio on public.vuelos
  for select to authenticated
  using ((select privado.tripulante_actual()) in (piloto_id, copiloto_id));
create policy vuelos_insert_director on public.vuelos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy vuelos_insert_piloto on public.vuelos
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and (select privado.tripulante_actual()) in (piloto_id, copiloto_id)
    and fuente_importacion is null
  );
create policy vuelos_update_director on public.vuelos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy vuelos_delete_director on public.vuelos
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.9 adjuntos: director todo; el piloto ve los de sus vuelos y sus
--     certificados, y adjunta archivos a sus vuelos.
create policy adjuntos_select_director on public.adjuntos
  for select to authenticated
  using ((select privado.es_director()));
create policy adjuntos_select_propio on public.adjuntos
  for select to authenticated
  using (
    (vuelo_id is not null and privado.vuelo_es_propio(vuelo_id::text))
    or (certificado_id is not null and privado.certificado_es_propio(certificado_id::text))
  );
create policy adjuntos_insert_director on public.adjuntos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy adjuntos_insert_piloto on public.adjuntos
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and vuelo_id is not null
    and privado.vuelo_es_propio(vuelo_id::text)
  );
create policy adjuntos_update_director on public.adjuntos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy adjuntos_delete_director on public.adjuntos
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.10 programacion_dias: director todo; el tripulante ve la suya (P7).
create policy programacion_dias_select_director on public.programacion_dias
  for select to authenticated
  using ((select privado.es_director()));
create policy programacion_dias_select_propio on public.programacion_dias
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy programacion_dias_insert_director on public.programacion_dias
  for insert to authenticated
  with check ((select privado.es_director()));
create policy programacion_dias_update_director on public.programacion_dias
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy programacion_dias_delete_director on public.programacion_dias
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.11 horas_importadas: director todo; el tripulante ve las suyas (sus horas).
create policy horas_importadas_select_director on public.horas_importadas
  for select to authenticated
  using ((select privado.es_director()));
create policy horas_importadas_select_propio on public.horas_importadas
  for select to authenticated
  using (tripulante_id = (select privado.tripulante_actual()));
create policy horas_importadas_insert_director on public.horas_importadas
  for insert to authenticated
  with check ((select privado.es_director()));
create policy horas_importadas_update_director on public.horas_importadas
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy horas_importadas_delete_director on public.horas_importadas
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.12 reportes_mensuales: solo director.
create policy reportes_mensuales_select_director on public.reportes_mensuales
  for select to authenticated
  using ((select privado.es_director()));
create policy reportes_mensuales_insert_director on public.reportes_mensuales
  for insert to authenticated
  with check ((select privado.es_director()));
create policy reportes_mensuales_update_director on public.reportes_mensuales
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy reportes_mensuales_delete_director on public.reportes_mensuales
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.13 reportes_mensuales_archivos: solo director.
create policy reportes_mensuales_archivos_select_director on public.reportes_mensuales_archivos
  for select to authenticated
  using ((select privado.es_director()));
create policy reportes_mensuales_archivos_insert_director on public.reportes_mensuales_archivos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy reportes_mensuales_archivos_update_director on public.reportes_mensuales_archivos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy reportes_mensuales_archivos_delete_director on public.reportes_mensuales_archivos
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.14 documentos: solo director.
create policy documentos_select_director on public.documentos
  for select to authenticated
  using ((select privado.es_director()));
create policy documentos_insert_director on public.documentos
  for insert to authenticated
  with check ((select privado.es_director()));
create policy documentos_update_director on public.documentos
  for update to authenticated
  using ((select privado.es_director()))
  with check ((select privado.es_director()));
create policy documentos_delete_director on public.documentos
  for delete to authenticated
  using ((select privado.es_director()));

-- 6.15 respaldos: solo admin (P14).
create policy respaldos_select_admin on public.respaldos
  for select to authenticated
  using ((select privado.es_admin()));
create policy respaldos_insert_admin on public.respaldos
  for insert to authenticated
  with check ((select privado.es_admin()));
create policy respaldos_update_admin on public.respaldos
  for update to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));
create policy respaldos_delete_admin on public.respaldos
  for delete to authenticated
  using ((select privado.es_admin()));

-- 6.16 auditoria: director y admin leen. Nadie escribe desde la API: solo el
--      trigger registrar_auditoria (security definer).
create policy auditoria_select_director on public.auditoria
  for select to authenticated
  using ((select privado.es_director()));
-- [RLS-FIN]


-- [STORAGE-INICIO]
-- =============================================================================
-- 7. Storage: buckets privados y políticas sobre storage.objects
--    Ruta: <id del registro dueño>/<nombre de archivo> (la primera carpeta la
--    lee storage.foldername(name)). Subir = insert; descargar y listar = select;
--    sobrescribir (upsert) = select + update; borrar = delete.
--    Límites de tamaño y tipos MIME: pendientes (Fase 1.2).
-- =============================================================================

insert into storage.buckets (id, name, public)
values
  ('vuelos-adjuntos', 'vuelos-adjuntos', false),
  ('mantenimiento-adjuntos', 'mantenimiento-adjuntos', false),
  ('tripulacion-certificados', 'tripulacion-certificados', false),
  ('reportes', 'reportes', false),
  ('respaldos', 'respaldos', false);

-- 7.1 vuelos-adjuntos: <vuelo_id>/<archivo>
--     Director todo; el piloto descarga y sube archivos de sus vuelos
--     (sin upsert: no tiene update).
create policy vuelos_adjuntos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'vuelos-adjuntos'
    and (
      (select privado.es_director())
      or privado.vuelo_es_propio((storage.foldername(name))[1])
    )
  );
create policy vuelos_adjuntos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'vuelos-adjuntos'
    and (
      (select privado.es_director())
      or ((select privado.es_piloto()) and privado.vuelo_es_propio((storage.foldername(name))[1]))
    )
  );
create policy vuelos_adjuntos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'vuelos-adjuntos' and (select privado.es_director()))
  with check (bucket_id = 'vuelos-adjuntos' and (select privado.es_director()));
create policy vuelos_adjuntos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'vuelos-adjuntos' and (select privado.es_director()));

-- 7.2 mantenimiento-adjuntos: <servicio_id>/<archivo>. Solo director.
create policy mantenimiento_adjuntos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()));
create policy mantenimiento_adjuntos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()));
create policy mantenimiento_adjuntos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()))
  with check (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()));
create policy mantenimiento_adjuntos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'mantenimiento-adjuntos' and (select privado.es_director()));

-- 7.3 tripulacion-certificados: <certificado_id>/<archivo>
--     Director todo; el tripulante descarga los de sus certificados.
create policy tripulacion_certificados_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'tripulacion-certificados'
    and (
      (select privado.es_director())
      or privado.certificado_es_propio((storage.foldername(name))[1])
    )
  );
create policy tripulacion_certificados_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tripulacion-certificados' and (select privado.es_director()));
create policy tripulacion_certificados_update on storage.objects
  for update to authenticated
  using (bucket_id = 'tripulacion-certificados' and (select privado.es_director()))
  with check (bucket_id = 'tripulacion-certificados' and (select privado.es_director()));
create policy tripulacion_certificados_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'tripulacion-certificados' and (select privado.es_director()));

-- 7.4 reportes: mensuales/<YYYY-MM>/<archivo> y documentos/<documento_id>/<archivo>.
--     Solo director.
create policy reportes_select on storage.objects
  for select to authenticated
  using (bucket_id = 'reportes' and (select privado.es_director()));
create policy reportes_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'reportes' and (select privado.es_director()));
create policy reportes_update on storage.objects
  for update to authenticated
  using (bucket_id = 'reportes' and (select privado.es_director()))
  with check (bucket_id = 'reportes' and (select privado.es_director()));
create policy reportes_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'reportes' and (select privado.es_director()));

-- 7.5 respaldos: <respaldo_id>.json. Solo admin.
create policy respaldos_select on storage.objects
  for select to authenticated
  using (bucket_id = 'respaldos' and (select privado.es_admin()));
create policy respaldos_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'respaldos' and (select privado.es_admin()));
create policy respaldos_update on storage.objects
  for update to authenticated
  using (bucket_id = 'respaldos' and (select privado.es_admin()))
  with check (bucket_id = 'respaldos' and (select privado.es_admin()));
create policy respaldos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'respaldos' and (select privado.es_admin()));
-- [STORAGE-FIN]

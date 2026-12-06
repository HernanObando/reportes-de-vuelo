-- Fase 8.2 (ajuste de revisión, ADR-0014): importar Excel y deshacer importaciones pasan a ser solo del
-- admin (decisión de Darío). Cambia la comprobación de rol de las dos funciones (el resto de cada cuerpo es
-- idéntico al de 20261206150000) y las políticas de la tabla importaciones. Las funciones siguen siendo
-- SECURITY INVOKER: la RLS de las demás tablas manda igual. No cambia permisos (grant/revoke) ni datos.

drop policy importaciones_select_director on public.importaciones;
drop policy importaciones_insert_director on public.importaciones;
drop policy importaciones_update_director on public.importaciones;

create policy importaciones_select_admin on public.importaciones
  for select to authenticated
  using ((select privado.es_admin()));
create policy importaciones_insert_admin on public.importaciones
  for insert to authenticated
  with check ((select privado.es_admin()));
create policy importaciones_update_admin on public.importaciones
  for update to authenticated
  using ((select privado.es_admin()))
  with check ((select privado.es_admin()));

create or replace function privado.importar_libro(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_tipo text := p ->> 'tipo';
  v_archivo text := btrim(coalesce(p ->> 'archivo', ''));
  v_fuente text;
  v_sobrescribir boolean := coalesce((p ->> 'sobrescribir_programacion')::boolean, false);
  v_mapa jsonb := '{}'::jsonb;
  v_nuevo record;
  v_tid uuid;
  v_tripulantes uuid[] := '{}';
  v_vuelos uuid[] := '{}';
  v_horas uuid[] := '{}';
  v_horas_previas jsonb := '[]'::jsonb;
  v_horas_previas_ids uuid[] := '{}';
  v_programacion uuid[] := '{}';
  v_programacion_previas jsonb := '[]'::jsonb;
  v_programacion_previas_ids uuid[] := '{}';
begin
  if not (select privado.es_admin()) then
    raise exception 'No tienes permiso para importar archivos.' using errcode = '42501';
  end if;
  if v_tipo is null or v_tipo not in ('control', 'horas', 'programacion') then
    raise exception 'El tipo de archivo no es válido.' using errcode = '22023';
  end if;
  if v_archivo = '' then
    raise exception 'Falta el nombre del archivo.' using errcode = '22023';
  end if;
  if jsonb_array_length(coalesce(p -> 'vuelos', '[]'::jsonb))
     + jsonb_array_length(coalesce(p -> 'horas', '[]'::jsonb))
     + jsonb_array_length(coalesce(p -> 'programacion', '[]'::jsonb)) > 20000 then
    raise exception 'El archivo tiene demasiadas filas para una sola importación.' using errcode = '22023';
  end if;
  v_fuente := 'excel: ' || left(v_archivo, 200);

  -- 2.1 Tripulantes nuevos (los que el usuario pidió crear). `clave` es el nombre normalizado.
  for v_nuevo in
    select * from jsonb_to_recordset(coalesce(p -> 'tripulantes_nuevos', '[]'::jsonb))
      as x (clave text, nombre text, cargo text)
  loop
    insert into public.tripulantes (nombre, cargo)
    values (btrim(v_nuevo.nombre), v_nuevo.cargo)
    returning id into v_tid;
    v_mapa := v_mapa || jsonb_build_object(v_nuevo.clave, v_tid);
    v_tripulantes := v_tripulantes || v_tid;
  end loop;

  -- 2.2 CONTROL DE VUELOS: vuelos importados. Con fuente_importacion no se exigen horas
  --     coherentes ni se marca la programación (el trigger sincronizar_programacion los ignora).
  --     Si el número de vuelo ya existe en esa aeronave, la fila se omite (no se duplica).
  if v_tipo = 'control' then
    with entrada as (
      select * from jsonb_to_recordset(coalesce(p -> 'vuelos', '[]'::jsonb)) as x (
        fecha date, aeronave_id uuid, piloto_id uuid, piloto_clave text,
        copiloto_id uuid, copiloto_clave text, origen text, destino text,
        hora_encendido time, hora_apagado time, hora_despegue time, hora_aterrizaje time,
        tiempo_total_min integer, tiempo_vuelo_min integer, tipo_vuelo text,
        numero_hoja text, operador text, observaciones text, numero_vuelo_importado text
      )
    ), nuevos as (
      insert into public.vuelos (
        fecha, aeronave_id, piloto_id, copiloto_id, origen, destino,
        hora_encendido, hora_apagado, hora_despegue, hora_aterrizaje,
        tiempo_total_min, tiempo_vuelo_min, tipo_vuelo, numero_hoja, operador, observaciones,
        fuente_importacion, numero_vuelo_importado
      )
      select
        e.fecha, e.aeronave_id,
        coalesce(e.piloto_id, (v_mapa ->> e.piloto_clave)::uuid),
        coalesce(e.copiloto_id, (v_mapa ->> e.copiloto_clave)::uuid),
        e.origen, e.destino,
        e.hora_encendido, e.hora_apagado, e.hora_despegue, e.hora_aterrizaje,
        e.tiempo_total_min, e.tiempo_vuelo_min, e.tipo_vuelo, e.numero_hoja, e.operador,
        e.observaciones, v_fuente, e.numero_vuelo_importado
      from entrada e
      on conflict (aeronave_id, numero_vuelo_importado) where numero_vuelo_importado is not null
        do nothing
      returning id
    )
    select coalesce(array_agg(id), '{}'::uuid[]) into v_vuelos from nuevos;
  end if;

  -- 2.3 HORAS DIARIAS: una fila por tripulante y día. Se anotan los valores que se reemplazan.
  if v_tipo = 'horas' then
    select coalesce(array_agg(h.id), '{}'::uuid[]),
           coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'minutos', h.minutos, 'fuente', h.fuente)),
                    '[]'::jsonb)
      into v_horas_previas_ids, v_horas_previas
      from public.horas_importadas h
      join (
        select coalesce(x.tripulante_id, (v_mapa ->> x.tripulante_clave)::uuid) as tripulante_id, x.fecha
        from jsonb_to_recordset(coalesce(p -> 'horas', '[]'::jsonb)) as x (
          tripulante_id uuid, tripulante_clave text, fecha date, minutos integer
        )
      ) e on e.tripulante_id = h.tripulante_id and e.fecha = h.fecha;

    with entrada as (
      select coalesce(x.tripulante_id, (v_mapa ->> x.tripulante_clave)::uuid) as tripulante_id,
             x.fecha, x.minutos
      from jsonb_to_recordset(coalesce(p -> 'horas', '[]'::jsonb)) as x (
        tripulante_id uuid, tripulante_clave text, fecha date, minutos integer
      )
    ), subidas as (
      insert into public.horas_importadas (tripulante_id, fecha, minutos, fuente)
      select e.tripulante_id, e.fecha, e.minutos, v_fuente from entrada e
      on conflict (tripulante_id, fecha)
        do update set minutos = excluded.minutos, fuente = excluded.fuente
      returning id
    )
    select coalesce(array_agg(id) filter (where id <> all (v_horas_previas_ids)), '{}'::uuid[])
      into v_horas from subidas;
  end if;

  -- 2.4 PROGRAMACIÓN: solo estado_programado (el cumplido no se toca). Un día que ya tenía otro
  --     estado programado solo cambia si el usuario confirmó sobrescribir.
  if v_tipo = 'programacion' then
    select coalesce(array_agg(d.id), '{}'::uuid[]),
           coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'estado_programado', d.estado_programado)),
                    '[]'::jsonb)
      into v_programacion_previas_ids, v_programacion_previas
      from public.programacion_dias d
      join (
        select coalesce(x.tripulante_id, (v_mapa ->> x.tripulante_clave)::uuid) as tripulante_id, x.fecha
        from jsonb_to_recordset(coalesce(p -> 'programacion', '[]'::jsonb)) as x (
          tripulante_id uuid, tripulante_clave text, fecha date, estado text
        )
      ) e on e.tripulante_id = d.tripulante_id and e.fecha = d.fecha;

    with entrada as (
      select coalesce(x.tripulante_id, (v_mapa ->> x.tripulante_clave)::uuid) as tripulante_id,
             x.fecha, x.estado
      from jsonb_to_recordset(coalesce(p -> 'programacion', '[]'::jsonb)) as x (
        tripulante_id uuid, tripulante_clave text, fecha date, estado text
      )
    ), subidas as (
      insert into public.programacion_dias (tripulante_id, fecha, estado_programado)
      select e.tripulante_id, e.fecha, e.estado from entrada e
      on conflict (tripulante_id, fecha)
        do update set estado_programado = excluded.estado_programado
        where public.programacion_dias.estado_programado is null or v_sobrescribir
      returning id
    )
    select coalesce(array_agg(id) filter (where id <> all (v_programacion_previas_ids)), '{}'::uuid[])
      into v_programacion from subidas;
  end if;

  -- 2.5 Registro de la importación.
  insert into public.importaciones (id, archivo, tipo, resumen, creados, previos)
  values (
    v_id,
    v_archivo,
    v_tipo,
    coalesce(p -> 'resumen', '{}'::jsonb) || jsonb_build_object(
      'creados', jsonb_build_object(
        'tripulantes', cardinality(v_tripulantes),
        'vuelos', cardinality(v_vuelos),
        'horas', cardinality(v_horas),
        'programacion', cardinality(v_programacion)
      ),
      'reemplazados', jsonb_build_object(
        'horas', cardinality(v_horas_previas_ids),
        'programacion', cardinality(v_programacion_previas_ids)
      )
    ),
    jsonb_build_object(
      'tripulantes', to_jsonb(v_tripulantes),
      'vuelos', to_jsonb(v_vuelos),
      'horas', to_jsonb(v_horas),
      'programacion', to_jsonb(v_programacion)
    ),
    jsonb_build_object('horas', v_horas_previas, 'programacion', v_programacion_previas)
  );
  return v_id;
end;
$$;

create or replace function privado.deshacer_importacion(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.importaciones;
begin
  if not (select privado.es_admin()) then
    raise exception 'No tienes permiso para deshacer importaciones.' using errcode = '42501';
  end if;
  select * into r from public.importaciones where id = p_id for update;
  if not found then
    raise exception 'La importación no existe.' using errcode = 'P0002';
  end if;
  if r.estado <> 'aplicada' then
    raise exception 'Esa importación ya se deshizo.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.importaciones i where i.estado = 'aplicada' and i.created_at > r.created_at
  ) then
    raise exception 'Antes hay que deshacer las importaciones más recientes.' using errcode = 'P0001';
  end if;

  begin
    delete from public.vuelos
      where id in (select e::uuid from jsonb_array_elements_text(coalesce(r.creados -> 'vuelos', '[]'::jsonb)) as e);

    delete from public.horas_importadas
      where id in (select e::uuid from jsonb_array_elements_text(coalesce(r.creados -> 'horas', '[]'::jsonb)) as e);
    update public.horas_importadas h
      set minutos = x.minutos, fuente = x.fuente
      from jsonb_to_recordset(coalesce(r.previos -> 'horas', '[]'::jsonb)) as x (id uuid, minutos integer, fuente text)
      where h.id = x.id;

    -- Un día creado por la importación que ya tiene estado cumplido conserva ese estado.
    delete from public.programacion_dias
      where estado_cumplido is null
        and id in (select e::uuid from jsonb_array_elements_text(coalesce(r.creados -> 'programacion', '[]'::jsonb)) as e);
    update public.programacion_dias
      set estado_programado = null
      where estado_cumplido is not null
        and id in (select e::uuid from jsonb_array_elements_text(coalesce(r.creados -> 'programacion', '[]'::jsonb)) as e);
    update public.programacion_dias d
      set estado_programado = x.estado_programado
      from jsonb_to_recordset(coalesce(r.previos -> 'programacion', '[]'::jsonb)) as x (id uuid, estado_programado text)
      where d.id = x.id;

    delete from public.tripulantes
      where id in (select e::uuid from jsonb_array_elements_text(coalesce(r.creados -> 'tripulantes', '[]'::jsonb)) as e);
  exception when foreign_key_violation then
    raise exception 'No se puede deshacer: lo importado ya tiene otros datos que dependen de él.'
      using errcode = 'P0001';
  end;

  update public.importaciones
    set estado = 'deshecha', deshecha_en = now(), deshecha_por = auth.uid()
    where id = p_id;
end;
$$;

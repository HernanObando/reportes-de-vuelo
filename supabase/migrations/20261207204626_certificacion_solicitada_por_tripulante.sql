-- «Mis Datos»: el tripulante genera su propia certificación de horas (cuando el Director de
-- Operaciones no está disponible). Cambio mínimo de permisos: el piloto solo puede INSERTAR y LEER
-- las certificaciones que él mismo pidió. No gana permiso para modificar ni borrar, ni para ver las
-- de otros, las que expide la Dirección o los reportes mensuales. El director y el admin no cambian.
--
-- Quién y cuándo: documentos.created_by y created_at ya los fija el disparador fijar_metadatos.

-- Tripulante que pidió la certificación; null en las que genera el director o el admin. Sin llave
-- foránea a propósito: es un registro histórico y no debe cambiar ni impedir borrar la ficha.
alter table public.documentos add column tripulante_solicitante_id uuid;

create policy documentos_select_solicitante on public.documentos
  for select to authenticated
  using (
    (select privado.es_piloto())
    and tripulante_solicitante_id = (select privado.tripulante_actual())
  );

create policy documentos_insert_solicitante on public.documentos
  for insert to authenticated
  with check (
    (select privado.es_piloto())
    and tripulante_solicitante_id = (select privado.tripulante_actual())
    and categoria = 'Certificación de horas'
    and ruta like 'documentos/solicitadas/' || (select privado.tripulante_actual())::text || '/%'
    and id_legado is null
  );

-- Storage, bucket reportes: documentos/solicitadas/<tripulante_id>/<documento_id>/<archivo>.
-- El tamaño (10 MB) y el tipo de archivo ya los limita el bucket.
create policy reportes_select_solicitante on storage.objects
  for select to authenticated
  using (
    bucket_id = 'reportes'
    and (select privado.es_piloto())
    and (storage.foldername(name))[1] = 'documentos'
    and (storage.foldername(name))[2] = 'solicitadas'
    and (storage.foldername(name))[3] = (select privado.tripulante_actual())::text
  );

create policy reportes_insert_solicitante on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'reportes'
    and (select privado.es_piloto())
    and (storage.foldername(name))[1] = 'documentos'
    and (storage.foldername(name))[2] = 'solicitadas'
    and (storage.foldername(name))[3] = (select privado.tripulante_actual())::text
  );

-- Seguridad de archivos (aprobado por Darío, Fase 3.2): máximo 10 MB y solo PDF, JPG o PNG
-- en los buckets de archivos. El bucket respaldos (archivos JSON) se define en su fase.
--
-- La documentación oficial de Supabase muestra estas restricciones solo con el cliente JS
-- (updateBucket: fileSizeLimit, allowedMimeTypes) o el panel. Aquí se usan las columnas de
-- storage.buckets que lo guardan (file_size_limit bigint en bytes, allowed_mime_types text[]),
-- comprobadas en la base con information_schema. La migración 20261204153107 ya fijó 10 MB
-- en tripulacion-certificados; aquí se repite para dejar los cuatro buckets iguales.
-- 10 MB = 10 × 1024 × 1024 = 10485760 bytes. JPG = image/jpeg.
-- La app valida lo mismo antes de subir (src/shared/utils/archivos.ts).

update storage.buckets
set
  file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png']
where id in ('vuelos-adjuntos', 'mantenimiento-adjuntos', 'tripulacion-certificados', 'reportes');

-- Límite de 10 MB por archivo en el bucket tripulacion-certificados (decisión de Darío,
-- ajustes de la Fase 3.1).
--
-- La app valida el mismo límite antes de subir (TAMANO_MAXIMO_ADJUNTO_BYTES en
-- src/features/tripulacion/types.ts); el bucket es la segunda barrera. 10 MB = 10 × 1024 × 1024
-- bytes. Los demás buckets se ajustan en las fases de sus módulos.

update storage.buckets
set file_size_limit = 10485760
where id = 'tripulacion-certificados';

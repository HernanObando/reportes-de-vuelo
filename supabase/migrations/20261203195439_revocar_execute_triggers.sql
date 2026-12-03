-- =============================================================================
-- Migración 0002 — Quitar EXECUTE a PUBLIC en las funciones de trigger
--
-- En 20261128202445_esquema_inicial.sql el
-- `revoke execute on all functions in schema privado from public` se ejecutó
-- antes de crear estas cuatro funciones, así que conservaron el EXECUTE por
-- defecto para PUBLIC (incluido anon). No era explotable (una función de
-- trigger no se puede llamar directamente y anon no tiene USAGE en privado),
-- pero el diseño es que ninguna función de privado quede abierta a PUBLIC.
--
-- Probado antes de aplicar (Fase 1.2): los triggers se disparan aunque el rol
-- no tenga EXECUTE sobre la función (fijar_metadatos ya no lo tenía y funcionó
-- con el rol authenticated).
-- =============================================================================

revoke execute on function
  privado.registrar_auditoria(),
  privado.crear_perfil(),
  privado.sincronizar_programacion(),
  privado.actualizar_servicio_base()
from public;

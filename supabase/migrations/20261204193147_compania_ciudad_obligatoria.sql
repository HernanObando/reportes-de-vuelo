-- La ciudad de la compañía es obligatoria también en la base (decisión de Darío, cierre de la
-- Fase 3.2; ADR-0005, decisión 20). El formulario de Configuración ya la exige.
--
-- Antes de aplicarla se comprobó en solo lectura que la única fila de compania tiene ciudad.

alter table public.compania
  alter column ciudad set not null,
  add check (btrim(ciudad) <> '');

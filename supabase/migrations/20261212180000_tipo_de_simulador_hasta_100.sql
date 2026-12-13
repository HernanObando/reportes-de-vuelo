-- Fase 9.3a — Tipo de simulador hasta 100 caracteres (pedido de Darío, 12-dic-2026; ADR-0019).
-- La columna public.sesiones_simulador.equipo guarda lo que se escribe en «Tipo de simulador»
-- (ej. «Simulador estático IFR») y va en OBSERVACIONES de la bitácora. Su check permitía 30
-- caracteres; se amplía a 100. Solo cambia ese check: la columna, sus datos y lo demás quedan igual.
--
-- sesiones_simulador_equipo_check es el nombre que PostgreSQL le dio al check de la columna equipo
-- en 20261212150000_bitacora_de_pilotos.sql (<tabla>_<columna>_check). Se quita sin «if exists»:
-- si el nombre no coincide, la migración falla entera y no deja nada a medias.
--
-- Pendiente de aprobación de Darío: primero `supabase db push --dry-run`, después aplicar.

alter table public.sesiones_simulador
  drop constraint sesiones_simulador_equipo_check;

alter table public.sesiones_simulador
  add constraint sesiones_simulador_equipo_check
    check (btrim(equipo) <> '' and char_length(equipo) <= 100);

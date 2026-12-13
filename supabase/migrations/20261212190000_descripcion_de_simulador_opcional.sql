-- Fase 9.3a — Descripción del simulador opcional (pedido de Darío, 12-dic-2026; ADR-0019).
-- La columna public.sesiones_simulador.equipo pasa a usarse como la descripción opcional que
-- va en ETAPAS (ej. «Simulador IFR estático»); OBSERVACIONES ahora siempre dice «Simulador»,
-- automático, y ya no depende de esta columna. Se permite vacía o nula; si tiene texto, no puede
-- ser solo espacios y como máximo 100 caracteres (igual que el check anterior, que sí exigía
-- texto). Nada más cambia: ni la columna, ni sus datos existentes, ni el resto de la tabla.
--
-- sesiones_simulador_equipo_check es el nombre que PostgreSQL le dio al check de la columna
-- equipo en 20261212150000_bitacora_de_pilotos.sql y que 20261212180000_tipo_de_simulador_hasta_100.sql
-- ya reemplazó una vez (<tabla>_<columna>_check). Se quita sin «if exists»: si el nombre no
-- coincide, la migración falla entera y no deja nada a medias.
--
-- Pendiente de aprobación de Darío: primero `supabase db push --dry-run`, después aplicar.
-- Mientras no se aplique, el formulario «Reportar simulador» sigue exigiendo el campo, porque la
-- base todavía no permite vacío/nulo.

alter table public.sesiones_simulador
  alter column equipo drop not null;

alter table public.sesiones_simulador
  drop constraint sesiones_simulador_equipo_check;

alter table public.sesiones_simulador
  add constraint sesiones_simulador_equipo_check
    check (
      equipo is null
      or equipo = ''
      or (btrim(equipo) <> '' and char_length(equipo) <= 100)
    );

-- Datos fijos de cada plantilla (P1; decisión de Darío, Fase 3.2): código del formato,
-- revisión y fecha de revisión de control de vuelos, horas y programación.
--
-- Reemplazan la revisión y la fecha únicas (revision_plantillas, fecha_revision_plantillas),
-- que se quitan: la tabla no tenía filas. Valores por defecto = los del prototipo:
--   control de vuelos  4_XCL_AVI_BOG_COL_018 (hoja de control),
--   horas              4_XCL_AVI_COL_BOG_012 (compHoras),
--   programación       4_XCL_AVI_COL_BOG_011 (compProg),
--   revisión 'Rev. Original' y fecha 'Abril de 2025' (compHead).
-- La fecha de revisión es texto, como se imprime en la plantilla.

alter table public.compania
  add column codigo_control_vuelos text not null default '4_XCL_AVI_BOG_COL_018'
    check (btrim(codigo_control_vuelos) <> ''),
  add column revision_control_vuelos text not null default 'Rev. Original'
    check (btrim(revision_control_vuelos) <> ''),
  add column fecha_revision_control_vuelos text not null default 'Abril de 2025'
    check (btrim(fecha_revision_control_vuelos) <> ''),
  add column codigo_horas text not null default '4_XCL_AVI_COL_BOG_012'
    check (btrim(codigo_horas) <> ''),
  add column revision_horas text not null default 'Rev. Original'
    check (btrim(revision_horas) <> ''),
  add column fecha_revision_horas text not null default 'Abril de 2025'
    check (btrim(fecha_revision_horas) <> ''),
  add column codigo_programacion text not null default '4_XCL_AVI_COL_BOG_011'
    check (btrim(codigo_programacion) <> ''),
  add column revision_programacion text not null default 'Rev. Original'
    check (btrim(revision_programacion) <> ''),
  add column fecha_revision_programacion text not null default 'Abril de 2025'
    check (btrim(fecha_revision_programacion) <> ''),
  drop column revision_plantillas,
  drop column fecha_revision_plantillas;

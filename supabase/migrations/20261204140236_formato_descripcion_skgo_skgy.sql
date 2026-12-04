-- Formato de descripción de SKGO y SKGY (decisión de Darío, antes de la Fase 3.1).
--
-- Las demás filas de aeropuertos usan "Nombre, Ciudad" (por ejemplo 'Matecaña, Pereira').
-- La migración 20261204022029_corrige_skgo_agrega_skgy.sql dejó estas dos con el
-- departamento y otro orden; aquí se unifican.

update public.aeropuertos
set descripcion = 'Santa Ana, Cartago'
where codigo_oaci = 'SKGO';

update public.aeropuertos
set descripcion = 'Guaymaral, Chía'
where codigo_oaci = 'SKGY';

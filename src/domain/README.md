# src/domain

Reglas de negocio puras, **sin React ni acceso a base de datos**: cálculo de horas y límites
(día, quincena, mes, trimestre, año), niveles de fatiga, descansos, asignaciones consecutivas,
conversión de combustible, vigencias de certificados, etc.

- Solo funciones puras (misma entrada → misma salida, sin efectos secundarios).
- Cada regla con sus pruebas en Vitest junto al archivo (`*.test.ts`).
- Las horas se manejan en minutos enteros.

Vacío en la Fase 0. Ver `docs/legacy/INVENTARIO.md` para las reglas a implementar.

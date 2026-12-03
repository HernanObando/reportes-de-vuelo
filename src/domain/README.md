# src/domain

Reglas de negocio puras, **sin React ni acceso a base de datos**: cálculo de horas y límites
(día, quincena, mes, trimestre, año), niveles de fatiga, descansos, asignaciones consecutivas,
conversión de combustible, vigencias de certificados, etc.

- Solo funciones puras (misma entrada → misma salida, sin efectos secundarios).
- Cada regla con sus pruebas en Vitest junto al archivo (`*.test.ts`).
- Las horas se manejan en minutos enteros.

Implementado (Fase 2.1, ver `docs/decisiones/ADR-0003-reglas-horas.md`):

- `tiempos.ts`: horas `HH:MM`, cruce de medianoche, formatos y validación de tiempos del vuelo.
- `horas.ts`: horas por tripulante y periodo, minutos por día, quincenas y semanas.
- `limites.ts`: límites, estado verde/ámbar/rojo y nivel de fatiga.
- `__legacy__/prototipo.ts`: copia literal de funciones del prototipo, solo para las pruebas de
  paridad (`paridad.test.ts`). No usar desde la aplicación.

Pendiente: descansos, asignaciones consecutivas, combustible y vigencias (ver
`docs/legacy/INVENTARIO.md`).

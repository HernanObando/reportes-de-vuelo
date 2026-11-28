# src/lib

Adaptadores de infraestructura: aquí irán el cliente de base de datos, la generación de
Excel y PDF (plantillas de `docs/plantillas/`) y las utilidades de fechas
(zona horaria America/Bogota).

Los servicios de cada módulo (`features/*/services`) usan esta capa; los componentes nunca
la llaman directamente.

Vacío en la Fase 0: la elección de librerías está pendiente.

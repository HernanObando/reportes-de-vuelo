# src/lib

Adaptadores de infraestructura. Los servicios de cada módulo (`features/*/services`) usan esta capa; los
componentes y los hooks nunca la llaman directamente (lo comprueba `npm run lint`).

Contenido actual:

- `supabase.ts`: cliente de Supabase para el frontend (Fase 1.2). Usa la URL y la clave publicable de
  `.env.local` (ver `.env.example`). Nunca la clave secreta ni la `service_role`.
- `database.types.ts`: tipos de la base de datos generados con
  `npx supabase gen types --lang typescript --remote`. No se edita a mano; Prettier lo ignora.
- `errores.ts`: traduce los errores de Supabase (PostgREST y Storage) a `ErrorDeDatos` con el mensaje en
  español. Los services lo usan con `aErrorDeDatos` (Fase 3.1, ADR-0005).
- `archivos.ts`: `nombreDeArchivoSeguro` para las rutas de Storage, sin tildes ni espacios (Fase 3.1).

- `excel/`: libros de Excel sobre las plantillas de la compañía (Fase 7.1, ADR-0010). `libroExcel.ts` abre
  el `.xlsx` con jszip y escribe solo valores en las celdas; `controlVuelos.ts`, `horasPilotos.ts` y
  `programacionPilotos.ts` llenan cada plantilla. Las hojas se pueden copiar con su tabla (nombre e id nuevos),
  para más de 5 pilotos o para una aeronave sin hoja. Se carga solo al descargar (`import('@/lib/excel')`).
  `paraPruebas.ts` es solo para las pruebas (lee las plantillas del disco y abre los libros con exceljs).

Pendiente: PDF con las plantillas (Fase 7.2).

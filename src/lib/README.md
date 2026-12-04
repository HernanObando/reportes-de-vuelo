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

Pendiente: generación de Excel y PDF con las plantillas de `docs/plantillas/` (Fase 7).

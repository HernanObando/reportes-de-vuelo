// Módulo configuracion (Fase 3.2): datos de la compañía y de las plantillas.
export { ConfiguracionPage } from './components/ConfiguracionPage'
// Los leen los módulos que arman cartas y reportes (RLS: todos los roles leen).
export { useCompania } from './hooks/useCompania'
export type { Compania } from './types'
// Firma del Director de operaciones (Fase 9.3c, ADR-0022): casilla «Incluir mi firma», diálogo
// de la contraseña antes de firmar y descarga de la firma para ponerla en un documento.
export {
  FIRMA_DE_OTRO_USUARIO,
  useEstadoDeLaFirma,
  useFirmarConContrasena,
  useIncluirFirma,
} from './hooks/useFirmaDirector'
export type { EstadoDeLaFirma } from './hooks/useFirmaDirector'
export type { FirmaDescargada } from './services/firmaService'

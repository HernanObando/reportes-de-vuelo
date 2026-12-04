// Módulo configuracion (Fase 3.2): datos de la compañía y de las plantillas.
export { ConfiguracionPage } from './components/ConfiguracionPage'
// Los leen los módulos que arman cartas y reportes (RLS: todos los roles leen).
export { useCompania } from './hooks/useCompania'
export type { Compania } from './types'

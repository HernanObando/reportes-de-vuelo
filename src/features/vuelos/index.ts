// Módulo vuelos: registro de vuelo (Fase 4.1) e historial, edición y eliminación (Fase 4.2).
export { VueloPage } from './components/VueloPage'
export { HistorialPage } from './components/HistorialPage'
export { MisVuelosPage } from './components/MisVuelosPage'
export { DetalleVueloPage } from './components/DetalleVueloPage'
export { EditarVueloPage } from './components/EditarVueloPage'
export { CombustiblePage } from './components/CombustiblePage'
// Otros módulos la usan: el panel de horas (lista de pilotos) y su caché de consultas.
export { useDirectorioTripulacion } from './hooks/useDirectorioTripulacion'
export { CLAVE_VUELOS } from './hooks/claves'
export type { CargoTripulacion, TipoVuelo, TripulanteDelDirectorio } from './types'
// Etiquetas de los tipos de vuelo (estadística mensual de Aerocivil, Fase 7.3; OBSERVACIONES de la
// bitácora, Fase 9.3a).
export { TIPOS_VUELO } from './types'
export { etiquetaTipoVuelo } from './components/formato'

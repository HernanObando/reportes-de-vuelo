// Módulo mantenimiento (Fase 3.2): flota de aeronaves y su estado de mantenimiento.
export { MantenimientoPage } from './components/MantenimientoPage'
export { ServiciosAeronavePage } from './components/ServiciosAeronavePage'
// La flota la usan otros módulos (tripulación: aeronave del chequeo y equipo del curso).
export { useAeronaves } from './hooks/useAeronaves'
export type { Aeronave } from './types'
// Registrar un vuelo cambia las horas de la aeronave: el módulo de vuelos refresca esta caché.
export { CLAVE_MANTENIMIENTO } from './hooks/claves'

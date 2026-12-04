// Tipos del módulo mantenimiento (Fase 3.2): flota de aeronaves.

/** Aeronave de la flota (tabla aeronaves). Horas en minutos enteros (ADR-0002, decisión 4). */
export interface Aeronave {
  id: string
  matricula: string
  modelo: string | null
  /** 3000 (50 h) o 6000 (100 h): CHECK de aeronaves.intervalo_servicio_min. */
  intervaloServicioMin: number
  horasInicialesMin: number
  /** Horas totales de la aeronave en el último servicio. */
  servicioBaseMin: number
  activa: boolean
  /**
   * Suma del tiempo de vuelo de sus vuelos (vista aeronaves_minutos_vuelo). 0 mientras no
   * haya vuelos: el registro de vuelos llega en la Fase 4.
   */
  minutosVuelo: number
}

/** Datos que se escriben al crear o editar una aeronave. */
export interface DatosAeronave {
  matricula: string
  modelo: string | null
  intervaloServicioMin: number
  horasInicialesMin: number
  servicioBaseMin: number
  activa: boolean
}

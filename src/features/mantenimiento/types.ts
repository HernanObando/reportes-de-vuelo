// Tipos del módulo mantenimiento (Fase 3.2): flota de aeronaves.
import type { ClaseDeAeronave } from '@/domain/bitacora'

/** Aeronave de la flota (tabla aeronaves). Horas en minutos enteros (ADR-0002, decisión 4). */
export interface Aeronave {
  id: string
  matricula: string
  modelo: string | null
  /** Características del avión para la bitácora de pilotos (Fase 9.3a, ADR-0019). */
  marca: string | null
  clase: ClaseDeAeronave | null
  /** Tipo de aeronave, p. ej. PA31 o C208. */
  tipo: string | null
  marcaMotor: string | null
  /** Caballos de fuerza (H.P.). */
  hp: number | null
  /** 3000 (50 h) o 6000 (100 h): CHECK de aeronaves.intervalo_servicio_min. */
  intervaloServicioMin: number
  horasInicialesMin: number
  /** Horas totales de la aeronave en el último servicio. */
  servicioBaseMin: number
  /**
   * Base anterior a cualquier servicio registrado: a ella vuelve la aeronave si se eliminan
   * todos sus servicios (ADR-0008).
   */
  servicioBaseInicialMin: number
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
  /** Características del avión para la bitácora de pilotos (Fase 9.3a, ADR-0019). */
  marca: string | null
  clase: ClaseDeAeronave | null
  /** Tipo de aeronave, p. ej. PA31 o C208. */
  tipo: string | null
  marcaMotor: string | null
  /** Caballos de fuerza (H.P.). */
  hp: number | null
  intervaloServicioMin: number
  horasInicialesMin: number
  servicioBaseMin: number
  activa: boolean
}

/** Bucket privado de Storage con los documentos de los servicios (ADR-0002). */
export const BUCKET_MANTENIMIENTO = 'mantenimiento-adjuntos'

/** 'servicio' = servicio realizado; 'ajuste' = ajuste manual de «faltan para el próximo servicio». */
export type TipoDeServicio = 'servicio' | 'ajuste'

/** Servicio de mantenimiento realizado (tabla servicios_mantenimiento). Horas en minutos. */
export interface ServicioMantenimiento {
  id: string
  aeronaveId: string
  /** "AAAA-MM-DD". */
  fecha: string
  /** Horas totales de la aeronave cuando se hizo el servicio. */
  horasAeronaveMin: number
  notas: string | null
  tipo: TipoDeServicio
  /** Momento de creación (ISO): desempata servicios de la misma fecha. */
  creadoEn: string
}

/** Datos que se escriben al registrar o editar un servicio (ya validados). */
export interface DatosServicio {
  fecha: string
  horasAeronaveMin: number
  notas: string | null
  /** Solo al registrar un ajuste manual; sin él, un registro nuevo es 'servicio' y al editar no cambia. */
  tipo?: TipoDeServicio
}

/** Documento de un servicio (tabla adjuntos). */
export interface AdjuntoDeServicio {
  id: string
  servicioId: string
  ruta: string
  nombreArchivo: string
  tipoMime: string | null
  tamanoBytes: number | null
}

/** Servicios de una aeronave, del más reciente al más antiguo, con sus documentos. */
export interface HistorialDeServicios {
  servicios: ServicioMantenimiento[]
  /** Documentos por id de servicio. Vacío para quien no puede verlos (el piloto). */
  adjuntos: Map<string, AdjuntoDeServicio[]>
}

/** Resultado de subir los documentos de un servicio ya guardado. */
export interface ResultadoAdjuntosServicio {
  subidos: number
  fallidos: { nombre: string; motivo: string }[]
}

export interface ResultadoGuardadoServicio {
  servicioId: string
  adjuntos: ResultadoAdjuntosServicio
}

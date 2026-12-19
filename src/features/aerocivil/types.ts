// Tipos del módulo aerocivil (Fases 7.1 a 7.3, ADR-0010 a ADR-0012): reportes mensuales en Excel
// y en PDF, cartas (certificación de horas y estadística del mes) y su archivo.
import type {
  CargoCertificado,
  CompaniaDeLaCarta,
  Licencia,
  VueloParaEstadistica,
} from '@/domain/cartas'
import type { FormatoDeDocumentoFirmado, TipoDeDocumentoFirmado } from '@/domain/firmaDirector'
import type { HorasImportadasDia } from '@/domain/horas'
import type { EstadoDeSolicitud } from '@/domain/solicitudesCertificado'
import type {
  AeronaveParaReporte,
  DiaDeProgramacion,
  EncabezadoPlantilla,
  LibroAerocivil,
  LibroPdf,
  TripulanteParaReporte,
  VueloParaReporte,
} from '@/domain/reportesAerocivil'

export type { LibroAerocivil, LibroPdf }

/** Máximo de filas que devuelve la API por consulta (límite por defecto de Supabase). */
export const TAMANO_PAGINA_API = 1000

/** Cargos que salen en HORAS y en PROGRAMACIÓN (como `pils()` del prototipo). */
export const CARGOS_DE_PILOTO: readonly string[] = ['piloto', 'copiloto']

/** Lo que se lee de la base para armar los reportes de un año. La base filtra por rol (RLS). */
export interface DatosDeReportes {
  anio: number
  /** Código, revisión y fecha de revisión de cada plantilla (Configuración, P1). */
  encabezados: {
    control: EncabezadoPlantilla
    horas: EncabezadoPlantilla
    programacion: EncabezadoPlantilla
  }
  aeronaves: AeronaveParaReporte[]
  /** Todos los tripulantes, por nombre (nombres de piloto y copiloto en CONTROL). */
  tripulantes: TripulanteParaReporte[]
  /** Solo pilotos y copilotos, por nombre (filas de HORAS y de PROGRAMACIÓN). */
  pilotos: TripulanteParaReporte[]
  /** Vuelos desde el 1 de noviembre del año anterior (trimestre de enero) hasta fin de año. */
  vuelos: VueloParaReporte[]
  /** Horas importadas de Excel en la misma ventana. */
  importadas: HorasImportadasDia[]
  /** Programación (programada y ajustes de la cumplida) del año. */
  programacion: DiaDeProgramacion[]
  /** Datos de la compañía para las cartas (Configuración). */
  compania: CompaniaDeLaCarta & { destinatarioEstadistica: string | null }
  /** Los mismos vuelos con lo que necesita la estadística del mes. */
  vuelosParaEstadistica: VueloParaEstadistica[]
}

/** Libro listo para descargar. */
export interface ArchivoGenerado {
  nombre: string
  datos: Uint8Array
  /** Avisos para el usuario (p. ej. aeronaves sin hoja en la plantilla). */
  avisos: string[]
}

// --- Archivo de reportes (Fase 7.3, ADR-0012) ----------------------------------------------

/** Bucket privado de Storage de los reportes (director y admin). */
export const BUCKET_REPORTES = 'reportes'

/** Valores de reportes_mensuales_archivos.tipo (CHECK de la tabla). */
export type TipoArchivoMensual =
  | 'reporte_aerocivil'
  | 'control_vuelos'
  | 'horas_tripulacion'
  | 'programacion_cumplida'
  | 'carta_estadistica'

/** PDF del mes que se archiva al generarlo: los tres libros y la carta de estadística. */
export type PdfDelMes = LibroPdf | 'estadistica'

/** Tipo de archivo de cada PDF del mes. */
export const TIPO_DE_ARCHIVO: Record<PdfDelMes, TipoArchivoMensual> = {
  control: 'control_vuelos',
  horas: 'horas_tripulacion',
  cumplida: 'programacion_cumplida',
  estadistica: 'carta_estadistica',
}

/** Nombre de cada tipo en la lista del archivo. */
export const ETIQUETA_DE_ARCHIVO: Record<TipoArchivoMensual, string> = {
  reporte_aerocivil: 'Reporte Aerocivil',
  control_vuelos: 'Control de vuelos',
  horas_tripulacion: 'Horas de pilotos',
  programacion_cumplida: 'Programación cumplida',
  carta_estadistica: 'Carta de estadística',
}

/** Categoría de documentos de las certificaciones (como el prototipo). */
export const CATEGORIA_CERTIFICACION = 'Certificación de horas'

export interface ArchivoArchivado {
  tipo: TipoArchivoMensual
  nombre: string
  ruta: string
  generadoEn: string
}

/** Un mes del archivo: sus PDF (uno por tipo; al regenerar se reemplaza). */
export interface MesArchivado {
  anioMes: string
  estadisticasGeneradasEn: string
  archivos: ArchivoArchivado[]
}

/** Certificación archivada (tabla documentos). Cada certificación generada es un documento nuevo. */
export interface CertificacionArchivada {
  id: string
  nombre: string
  fecha: string
  ruta: string
  /** La generó el propio tripulante desde «Mis Datos». */
  solicitadaPorTripulante: boolean
  /** La firmó el Director de operaciones al aprobar una solicitud del tripulante (Fase 9.3c). */
  firmadaPorElDirector: boolean
}

/** PDF generado y archivado; si no se pudo archivar, el motivo (el archivo ya se descargó). */
export interface ResultadoDeArchivo {
  archivo: ArchivoGenerado
  errorAlArchivar: string | null
}

// --- Certificación de horas ---------------------------------------------------------------

/** Piloto o copiloto que se puede certificar, con sus datos del tablero de tripulación. */
export interface TripulanteCertificable {
  id: string
  nombre: string
  cargo: CargoCertificado
  documento: string | null
  activo: boolean
  licencias: Licencia[]
}

export interface PedidoDeCertificacion {
  tripulanteId: string
  desde: string
  hasta: string
  /** Destinatario (un renglón por línea); vacío: «A quien corresponda». */
  destinatario: string
}

// --- Firma del Director de operaciones (Fase 9.3c, ADR-0022) ---------------------------------

/** Documento que salió con la firma (tabla documentos_firmados; solo lectura). */
export interface DocumentoFirmado {
  id: string
  tipo: TipoDeDocumentoFirmado
  formato: FormatoDeDocumentoFirmado
  paraQuien: string
  desde: string
  hasta: string
  nombreArchivo: string
  firmadoEn: string
  firmadoPor: string | null
  /** Viene de una solicitud de certificado del piloto. */
  deSolicitud: boolean
}

/** Solicitud de certificado firmado que hace el piloto desde «Mis Datos». */
export interface SolicitudDeCertificado {
  id: string
  tripulanteId: string
  /** Nombre del tripulante (lista del director). */
  tripulante: string
  desde: string
  hasta: string
  motivo: string | null
  estado: EstadoDeSolicitud
  motivoRechazo: string | null
  creadaEn: string
  resueltaEn: string | null
  resueltaPor: string | null
  /** Certificado firmado (documentos), cuando se aprobó. */
  documento: { nombre: string; ruta: string } | null
}

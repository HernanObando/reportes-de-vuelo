// Tipos del módulo reportes (Fase 8.1, ADR-0013): estadísticas, bases de datos, respaldos y limpieza.
import type { DatosCombustible } from '@/domain/combustible'
import type { VueloParaEstadistica } from '@/domain/cartas'
import type { DocumentoFiltrable } from '@/domain/documentos'
import type { HorasImportadasDia } from '@/domain/horas'
import type { ArchivoLeido, CatalogosDeImportacion } from '@/domain/importacion'
import type { TipoDeArchivo } from '@/domain/importacionLectura'
import type { DocumentoDelPaquete } from '@/domain/retencion'

/** Filas por página al leer de la base (el máximo de la API de Supabase es 1000). */
export const TAMANO_PAGINA_API = 1000

/** Un vuelo con lo que necesitan las estadísticas: tiempos, tipo y combustible. */
export interface VueloDeEstadistica extends VueloParaEstadistica {
  combustible: DatosCombustible | null
}

export interface AeronaveDeEstadistica {
  id: string
  matricula: string
  modelo: string | null
}

export interface TripulanteDeEstadistica {
  id: string
  nombre: string
}

/** Todo lo que lee la pantalla de estadísticas para un mes. */
export interface DatosDeEstadisticas {
  /** Vuelos de los 12 meses que terminan en el mes elegido. */
  vuelos: VueloDeEstadistica[]
  aeronaves: AeronaveDeEstadistica[]
  tripulantes: TripulanteDeEstadistica[]
  /** Horas importadas de Excel del mes elegido. */
  importadas: HorasImportadasDia[]
}

/** Un respaldo guardado (fila de la tabla respaldos). */
export interface Respaldo {
  id: string
  fecha: string
  nota: string | null
  ruta: string
  tamanoBytes: number | null
}

/** Resultado de crear un respaldo: se descarga siempre; guardarlo en el servidor puede fallar. */
export interface ResultadoDeRespaldo {
  nombre: string
  datos: Uint8Array
  totalFilas: number
  /** Si no se pudo guardar en el servidor (la descarga sí sale). */
  errorAlGuardar: string | null
  respaldo: Respaldo | null
}

export interface ResultadoDeLimpieza {
  borrados: number
  sinBorrar: number
}

// --- Importación de los Excel anteriores (Fase 8.2, ADR-0014) --------------------------------

/** Una importación del registro (fila de la tabla importaciones). */
export interface Importacion {
  id: string
  archivo: string
  tipo: TipoDeArchivo
  estado: 'aplicada' | 'deshecha'
  creadaEn: string
  /** Nombre de quien importó (null si el usuario ya no existe). */
  creadaPor: string | null
  deshechaEn: string | null
  deshechaPor: string | null
  meses: string[]
  /** Lo que realmente creó la base. */
  creados: { tripulantes: number; vuelos: number; horas: number; programacion: number }
}

/** Lo que se lee de un archivo y de la base para armar la vista previa. */
export interface DatosDeLectura {
  archivo: ArchivoLeido
  /** null si el archivo no se reconoció (no hay nada que comparar). */
  catalogos: CatalogosDeImportacion | null
}

// --- Documentos subidos (Fase 9.2b) ---

export interface Documento extends DocumentoFiltrable {
  id: string
  bucket: string
  ruta: string
  tamanoBytes: number | null
  /** Qué es: la ruta del vuelo, el tipo de servicio o el tipo de certificado. */
  detalle:
    | { clase: 'vuelo'; origen: string; destino: string }
    | { clase: 'mantenimiento'; tipo: string }
    | { clase: 'certificado'; tipo: string; nombreCurso: string | null }
}

export interface DatosDeDocumentos {
  documentos: Documento[]
  aeronaves: { id: string; matricula: string }[]
  tripulantes: { id: string; nombre: string }[]
}

// --- Retención de documentos (Fase 9.2d, ADR-0018; director y admin) -------------------------

/** Un documento que cumplió el plazo (fila de documentos_archivables) con su carpeta del ZIP. */
export interface DocumentoArchivable extends DocumentoDelPaquete {
  adjuntoId: string
  bucket: string
  ruta: string
  tamanoBytes: number
}

/**
 * Paquete descargado del mes y sin aplicar. Solo habilita «Eliminar de la app» a quien lo descargó
 * (`propio`); a los demás se les muestra quién lo descargó.
 */
export interface PaqueteSinAplicar {
  id: string
  nombreArchivo: string
  creadoEn: string
  propio: boolean
  /** Nombre de quien lo descargó (null si no se conoce). */
  descargadoPor: string | null
  /** Documentos que se eliminarán al aplicarlo. */
  documentos: number
}

/** Un mes con documentos que cumplieron el plazo y cuya alerta se muestra hoy. */
export interface MesParaArchivar {
  mes: string
  documentos: DocumentoArchivable[]
  bytes: number
  paquete: PaqueteSinAplicar | null
}

/** El ZIP armado y ya registrado en paquetes_de_documentos. */
export interface CopiaDelMes {
  nombreArchivo: string
  datos: Uint8Array
}

export interface ResultadoDeArchivo {
  eliminados: number
  /** Archivos que no se pudieron borrar de Storage (los recoge Limpieza). */
  archivosSinBorrar: number
}

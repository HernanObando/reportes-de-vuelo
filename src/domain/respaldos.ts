/**
 * Respaldos y limpieza de archivos huérfanos (Fase 8.1, ADR-0013). Reglas puras: nombres,
 * contenido del respaldo y qué archivos de Storage no tienen fila. Prototipo: `dirv.bk`
 * (snap, crearResp). Solo el admin usa estas funciones (decisión P14).
 */

/**
 * Tablas que entran al respaldo, en orden de dependencias (las que se referencian primero).
 * No incluye `respaldos` (es la lista de los propios respaldos) ni las vistas.
 */
export const TABLAS_DEL_RESPALDO = [
  'compania',
  'aeropuertos',
  'tripulantes',
  'perfiles',
  'tripulante_licencias',
  'tripulante_certificados',
  'horas_previas_tripulante',
  'aeronaves',
  'servicios_mantenimiento',
  'vuelos',
  'sesiones_simulador',
  'vuelos_externos',
  'adjuntos',
  'programacion_dias',
  'horas_importadas',
  'reportes_mensuales',
  'reportes_mensuales_archivos',
  'documentos',
  // Firma del Director de operaciones (Fase 9.3c): las solicitudes apuntan a documentos y el
  // registro a las solicitudes. La imagen de la firma no va en el respaldo (está en Storage).
  'solicitudes_certificado',
  'documentos_firmados',
  'auditoria',
] as const

export type TablaDelRespaldo = (typeof TABLAS_DEL_RESPALDO)[number]

export const VERSION_DEL_RESPALDO = 1

/** Contenido del archivo JSON del respaldo. */
export interface ContenidoDelRespaldo {
  aplicacion: 'reportes-vuelo'
  version: number
  /** Instante de creación (ISO). */
  creado: string
  /** Filas de cada tabla tal como las devuelve la base. */
  tablas: Record<TablaDelRespaldo, unknown[]>
  /** Filas por tabla, para ver de un vistazo qué trae el respaldo. */
  conteos: Record<TablaDelRespaldo, number>
}

export function contenidoDelRespaldo(
  creado: Date,
  tablas: Record<TablaDelRespaldo, unknown[]>,
): ContenidoDelRespaldo {
  const conteos = Object.fromEntries(
    TABLAS_DEL_RESPALDO.map((t) => [t, tablas[t].length]),
  ) as Record<TablaDelRespaldo, number>
  return {
    aplicacion: 'reportes-vuelo',
    version: VERSION_DEL_RESPALDO,
    creado: creado.toISOString(),
    tablas,
    conteos,
  }
}

/** Total de filas de un respaldo. */
export const totalDeFilas = (conteos: Record<string, number>): number =>
  Object.values(conteos).reduce((suma, n) => suma + n, 0)

/** Nombre de descarga: "respaldo-AAAA-MM-DD-HHMM.json" en hora de Colombia. */
export function nombreDeArchivoDeRespaldo(instante: Date): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instante)
  const p = Object.fromEntries(partes.map((x) => [x.type, x.value])) as Record<string, string>
  return `respaldo-${p.year}-${p.month}-${p.day}-${p.hour}${p.minute}.json`
}

/** Ruta del respaldo en el bucket `respaldos`: `<id>.json` (política de Storage, P14). */
export const rutaDeRespaldo = (id: string): string => `${id}.json`

/** Tamaño legible: "850 B", "12,5 KB", "3,2 MB". */
export function tamanoLegible(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const unidades = ['KB', 'MB', 'GB']
  let valor = bytes / 1024
  let i = 0
  while (valor >= 1024 && i < unidades.length - 1) {
    valor /= 1024
    i++
  }
  return `${valor.toFixed(1).replace('.', ',')} ${unidades[i]}`
}

// --- Archivos huérfanos ------------------------------------------------------------------

/** Buckets de la aplicación donde se buscan huérfanos. */
export const BUCKETS_A_REVISAR = [
  'vuelos-adjuntos',
  'mantenimiento-adjuntos',
  'tripulacion-certificados',
  'simulador-certificados',
  'vuelos-externos-soportes',
  'reportes',
  'respaldos',
] as const

/** Un archivo de Storage con lo que dice el listado del bucket. */
export interface ObjetoDeStorage {
  bucket: string
  ruta: string
  tamanoBytes: number | null
  /** Fecha de creación (ISO) o null. */
  creado: string | null
}

export const claveDeObjeto = (bucket: string, ruta: string): string => `${bucket}\u0000${ruta}`

/**
 * Minutos que un archivo recién subido se deja en paz: la app sube el archivo y después guarda su
 * fila, así que uno muy reciente puede ser una subida en curso y no un huérfano.
 */
export const MARGEN_DE_SUBIDA_MIN = 10

/**
 * Archivos sin fila: los que no aparecen en `rutasConFila` (clave bucket + ruta) y no son
 * recientes (ver MARGEN_DE_SUBIDA_MIN). Un archivo con fila NUNCA sale en el resultado. Orden:
 * bucket y ruta.
 */
export function archivosHuerfanos(
  objetos: readonly ObjetoDeStorage[],
  rutasConFila: ReadonlySet<string>,
  ahora: Date,
): ObjetoDeStorage[] {
  const limite = ahora.getTime() - MARGEN_DE_SUBIDA_MIN * 60_000
  return objetos
    .filter((o) => !rutasConFila.has(claveDeObjeto(o.bucket, o.ruta)))
    .filter((o) => o.creado === null || new Date(o.creado).getTime() <= limite)
    .sort((a, b) => a.bucket.localeCompare(b.bucket) || a.ruta.localeCompare(b.ruta))
}

/** Suma de los tamaños conocidos. */
export const bytesDeObjetos = (objetos: readonly ObjetoDeStorage[]): number =>
  objetos.reduce((suma, o) => suma + (o.tamanoBytes ?? 0), 0)

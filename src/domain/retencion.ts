/**
 * Retención de documentos (Fase 9.2d, ADR-0018): los documentos de un mes se conservan en la app
 * 12 meses calendario (la norma exige mínimo 3). Cumplido el plazo, el director de operaciones o el
 * admin descarga una copia (ZIP) y luego los elimina de la app. Reglas puras: meses vencidos, textos de la alerta, rutas
 * dentro del ZIP y qué paquete o aplazamiento aplica.
 */
import { NOMBRES_DE_MES } from './reportesAerocivil'

/**
 * Meses calendario que se conservan los documentos. Debe ser el mismo valor de
 * `privado.meses_de_conservacion()` en la base (confirmado por Darío el 10-dic-2026).
 */
export const MESES_DE_CONSERVACION = 12

export type OrigenArchivable = 'vuelo' | 'mantenimiento' | 'certificado'

/** Carpeta raíz del ZIP para cada origen. */
export const CARPETA_DEL_ORIGEN: Readonly<Record<OrigenArchivable, string>> = {
  vuelo: 'vuelos',
  mantenimiento: 'mantenimiento',
  certificado: 'certificados',
}

/** Suma (o resta) meses a un mes "AAAA-MM". */
export function sumarMeses(mes: string, meses: number): string {
  const indice = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + meses
  const anio = Math.floor(indice / 12)
  const numero = indice - anio * 12 + 1
  return `${String(anio).padStart(4, '0')}-${String(numero).padStart(2, '0')}`
}

/**
 * Primer mes que todavía se conserva, para la fecha de hoy "AAAA-MM-DD" (Bogotá). Los documentos
 * con fecha anterior al día 1 de ese mes cumplieron el plazo. Es el mismo corte de
 * `privado.documentos_archivables`: inicio del mes de (hoy − 12 meses).
 */
export function mesDeCorte(hoy: string): string {
  return sumarMeses(hoy.slice(0, 7), -MESES_DE_CONSERVACION)
}

/** Meses "AAAA-MM" (sin repetir, del más antiguo al más reciente) con fechas que cumplieron el plazo. */
export function mesesVencidos(fechas: readonly (string | null)[], hoy: string): string[] {
  const corte = mesDeCorte(hoy)
  const meses = new Set<string>()
  for (const fecha of fechas) {
    if (fecha && fecha.slice(0, 7) < corte) meses.add(fecha.slice(0, 7))
  }
  return [...meses].sort()
}

/** "2020-03" → "marzo de 2020". */
export function mesEnLetras(mes: string): string {
  return `${NOMBRES_DE_MES[Number(mes.slice(5, 7)) - 1].toLowerCase()} de ${mes.slice(0, 4)}`
}

const BYTES_POR_MB = 1024 * 1024

/** Tamaño en megabytes con un decimal, con coma decimal: "1,5 MB". */
export function formatearMegabytes(bytes: number): string {
  if (bytes > 0 && bytes < BYTES_POR_MB / 10) return 'menos de 0,1 MB'
  const mb = Math.round((bytes / BYTES_POR_MB) * 10) / 10
  return `${mb.toFixed(1).replace('.', ',')} MB`
}

function cantidad(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`
}

/** «Documentos de marzo de 2020 cumplieron 12 meses: 3 archivos, 1,5 MB». */
export function textoDeAlerta(mes: string, archivos: number, bytes: number): string {
  return `Documentos de ${mesEnLetras(mes)} cumplieron ${MESES_DE_CONSERVACION} meses: ${cantidad(archivos, 'archivo', 'archivos')}, ${formatearMegabytes(bytes)}`
}

/** Texto del diálogo antes de eliminar los documentos de la app. */
export function textoDeConfirmacion(documentos: number): string {
  return `Se eliminarán ${cantidad(documentos, 'documento', 'documentos')} de la app. Asegúrate de haber guardado la copia.`
}

/** Nombre del ZIP de un mes: "documentos-2020-03.zip". */
export function nombreDelPaquete(mes: string): string {
  return `documentos-${mes}.zip`
}

/** Hasta cuándo se oculta la alerta con «Mantener por ahora»: el día 1 del mes siguiente a hoy. */
export function primerDiaDelMesSiguiente(hoy: string): string {
  return `${sumarMeses(hoy.slice(0, 7), 1)}-01`
}

export interface RetencionPospuesta {
  mes: string
  /** "AAAA-MM-DD": la alerta vuelve a verse ese día. */
  hasta: string
}

/** ¿La alerta del mes está oculta hoy por «Mantener por ahora»? */
export function alertaPospuesta(
  mes: string,
  pospuestas: readonly RetencionPospuesta[],
  hoy: string,
): boolean {
  return pospuestas.some((p) => p.mes === mes && p.hasta > hoy)
}

export interface PaqueteRegistrado {
  id: string
  mes: string
  nombreArchivo: string
  /** Instante ISO en que se registró (descargó) el paquete. */
  creadoEn: string
  creadoPor: string | null
  /** null mientras no se eliminen de la app los documentos del paquete. */
  aplicadoEn: string | null
}

/**
 * Paquete descargado del mes y todavía sin aplicar que se muestra en la alerta: el más reciente del
 * usuario (solo ese le habilita «Eliminar de la app»: la base solo deja aplicar los paquetes propios)
 * o, si no tiene, el más reciente de otra persona (se muestra «Copia descargada por …»).
 */
export function paquetePendiente<T extends PaqueteRegistrado>(
  mes: string,
  paquetes: readonly T[],
  usuarioId: string,
): T | null {
  let propio: T | null = null
  let ajeno: T | null = null
  for (const p of paquetes) {
    if (p.mes !== mes || p.aplicadoEn !== null) continue
    if (p.creadoPor === usuarioId) {
      if (!propio || p.creadoEn > propio.creadoEn) propio = p
    } else if (!ajeno || p.creadoEn > ajeno.creadoEn) {
      ajeno = p
    }
  }
  return propio ?? ajeno
}

/** Segmento de ruta seguro dentro del ZIP: sin separadores ni caracteres que Windows no admite. */
export function limpiarSegmento(texto: string): string {
  const sinControl = Array.from(texto, (c) => (c.charCodeAt(0) < 32 ? ' ' : c)).join('')
  const limpio = sinControl
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+$/, '')
  return limpio === '' ? 'sin-nombre' : limpio
}

export interface DocumentoDelPaquete {
  origen: OrigenArchivable
  /** "AAAA-MM-DD". */
  fecha: string
  /** Matrícula de la aeronave (vuelos y mantenimiento) o nombre del tripulante (certificados). */
  carpeta: string
  nombreArchivo: string
}

/** vuelos/2020-03-14/HK900/acta.pdf, mantenimiento/…/HK900/…, certificados/…/<tripulante>/…. */
export function rutaEnElPaquete(documento: DocumentoDelPaquete): string {
  return [
    CARPETA_DEL_ORIGEN[documento.origen],
    documento.fecha,
    limpiarSegmento(documento.carpeta),
    limpiarSegmento(documento.nombreArchivo),
  ].join('/')
}

/** Si dos archivos quedan con la misma ruta, al segundo le agrega " (2)" antes de la extensión, etc. */
export function rutasSinRepetir(rutas: readonly string[]): string[] {
  const usadas = new Set<string>()
  return rutas.map((ruta) => {
    let candidata = ruta
    const punto = ruta.lastIndexOf('.')
    const barra = ruta.lastIndexOf('/')
    const [base, extension] =
      punto > barra + 1 ? [ruta.slice(0, punto), ruta.slice(punto)] : [ruta, '']
    for (let n = 2; usadas.has(candidata); n++) candidata = `${base} (${n})${extension}`
    usadas.add(candidata)
    return candidata
  })
}

/** Rutas de Storage agrupadas por bucket, para borrarlas en una llamada por bucket. */
export function agruparPorBucket(
  archivos: readonly { bucket: string; ruta: string }[],
): Map<string, string[]> {
  const grupos = new Map<string, string[]>()
  for (const { bucket, ruta } of archivos) {
    grupos.set(bucket, [...(grupos.get(bucket) ?? []), ruta])
  }
  return grupos
}

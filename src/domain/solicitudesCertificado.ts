/**
 * Solicitudes de certificado firmado (Fase 9.3c, ADR-0022): el piloto pide desde Mis Datos su
 * certificación de horas firmada por el Director de operaciones, que la aprueba o la rechaza
 * con un motivo. Reglas puras.
 */
import { errorDelPeriodo, type Periodo } from './cartas'

export type EstadoDeSolicitud = 'pendiente' | 'aprobada' | 'rechazada'

export const ETIQUETA_DEL_ESTADO: Record<EstadoDeSolicitud, string> = {
  pendiente: 'Pendiente',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
}

/** Largo máximo del motivo de la solicitud y del motivo de rechazo (igual que en la base). */
export const LARGO_MAXIMO_DEL_MOTIVO = 300

/** Texto sin espacios de sobra, o null si queda vacío. */
export function motivoONulo(texto: string | null | undefined): string | null {
  const limpio = (texto ?? '').trim()
  return limpio ? limpio : null
}

/** Error de la solicitud para mostrar al piloto, o null si se puede enviar. */
export function errorDeLaSolicitud(solicitud: Periodo & { motivo?: string | null }): string | null {
  const periodo = errorDelPeriodo(solicitud)
  if (periodo) return periodo
  if ((motivoONulo(solicitud.motivo)?.length ?? 0) > LARGO_MAXIMO_DEL_MOTIVO) {
    return `El motivo no puede pasar de ${LARGO_MAXIMO_DEL_MOTIVO} caracteres.`
  }
  return null
}

/** Error del motivo de rechazo (obligatorio, el piloto lo ve), o null si es válido. */
export function errorDelRechazo(motivo: string | null | undefined): string | null {
  const limpio = motivoONulo(motivo)
  if (!limpio) return 'Escribe el motivo del rechazo: el piloto lo verá.'
  if (limpio.length > LARGO_MAXIMO_DEL_MOTIVO) {
    return `El motivo no puede pasar de ${LARGO_MAXIMO_DEL_MOTIVO} caracteres.`
  }
  return null
}

/** Cuántas solicitudes esperan respuesta del director. */
export function contarPendientes(solicitudes: readonly { estado: EstadoDeSolicitud }[]): number {
  return solicitudes.filter((s) => s.estado === 'pendiente').length
}

/**
 * Orden para mostrarlas: primero las pendientes (la más antigua arriba, se atiende primero) y
 * después las resueltas (la más reciente arriba).
 */
export function ordenarSolicitudes<T extends { estado: EstadoDeSolicitud; creadaEn: string }>(
  solicitudes: readonly T[],
): T[] {
  return [...solicitudes].sort((a, b) => {
    const pa = a.estado === 'pendiente'
    const pb = b.estado === 'pendiente'
    if (pa !== pb) return pa ? -1 : 1
    if (pa) return a.creadaEn.localeCompare(b.creadaEn)
    return b.creadaEn.localeCompare(a.creadaEn)
  })
}

// Textos de presentación de la flota (sin reglas de negocio: la situación de mantenimiento
// viene de src/domain/mantenimiento.ts).
import { INTERVALOS_SERVICIO_MIN, type SituacionMantenimiento } from '@/domain/mantenimiento'
import { formatearDuracion } from '@/domain/tiempos'
import type { OpcionSeleccion } from '@/shared/ui'

/** "H:MM"; con signo menos si es negativo (por ejemplo, horas desde el servicio mal cargadas). */
export function duracionParaMostrar(minutos: number): string {
  return minutos < 0 ? `−${formatearDuracion(-minutos)}` : formatearDuracion(minutos)
}

/** Intervalo de servicio en horas: "50 h", "100 h". */
export function textoIntervalo(minutos: number): string {
  return `${minutos / 60} h`
}

/** Opciones de "Servicio cada" (50 h o 100 h). */
export const OPCIONES_INTERVALO: readonly OpcionSeleccion[] = [
  { valor: '', etiqueta: '(Seleccione)' },
  ...INTERVALOS_SERVICIO_MIN.map((m) => ({ valor: String(m), etiqueta: textoIntervalo(m) })),
]

/** Texto del estado de mantenimiento, como "Restantes" de la vista del prototipo. */
export function textoEstado(s: SituacionMantenimiento): string {
  if (s.estado === 'rojo') return `Vencido por ${duracionParaMostrar(-s.restanteMin)}`
  const faltan = duracionParaMostrar(s.restanteMin)
  return s.estado === 'ambar' ? `Servicio próximo · faltan ${faltan}` : `Al día · faltan ${faltan}`
}

/** Nombre de cada tipo de fila del historial de servicios. */
export const NOMBRE_DEL_TIPO_DE_SERVICIO = {
  servicio: 'Servicio',
  ajuste: 'Ajuste manual',
} as const

/** Opciones del filtro del historial ('' = todos). */
export const OPCIONES_FILTRO_DE_TIPO: readonly OpcionSeleccion[] = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'servicio', etiqueta: 'Servicios' },
  { valor: 'ajuste', etiqueta: 'Ajustes manuales' },
]

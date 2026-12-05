import type { DiaProgramacion, EstadoProgramacion } from '@/domain/programacion'

export interface AspectoEstado {
  etiqueta: string
  letra: string
  /** Fondo de la casilla: colores del prototipo (`EST`, l. 329). */
  fondo: string
  /** Texto con contraste AA (4,5:1) sobre el fondo. */
  texto: string
}

const CLARO = '#ffffff'
const OSCURO = '#0e1b2e'

/**
 * Letras y colores del prototipo. VACACIONES (#d0457a) y OPERACIONES (#3d8c8c) se
 * oscurecieron un poco (#cc4277 y #378080): con los originales ningún color de letra
 * llegaba al contraste 4,5:1 (ADR-0009).
 */
export const ASPECTO_ESTADO: Record<EstadoProgramacion, AspectoEstado> = {
  vuelo: { etiqueta: 'VUELO', letra: 'V', fondo: '#2f7d4f', texto: CLARO },
  reserva: { etiqueta: 'RESERVA', letra: 'R', fondo: '#c78a1b', texto: OSCURO },
  libre: { etiqueta: 'LIBRE', letra: 'L', fondo: '#2f6fb5', texto: CLARO },
  simulador: { etiqueta: 'SIMULADOR', letra: 'S', fondo: '#7a4fb0', texto: CLARO },
  escuela_tierra: { etiqueta: 'ESCUELA DE TIERRA', letra: 'E', fondo: '#a05a2c', texto: CLARO },
  blanco: { etiqueta: 'BLANCO', letra: 'B', fondo: '#8a97a8', texto: OSCURO },
  vacaciones: { etiqueta: 'VACACIONES', letra: 'VC', fondo: '#cc4277', texto: CLARO },
  operaciones: { etiqueta: 'OPERACIONES', letra: 'O', fondo: '#378080', texto: CLARO },
}

/** Casilla vacía (sin asignar). */
export const ASPECTO_VACIO = { etiqueta: 'Vacío', fondo: '#eef1f6', texto: OSCURO }

export const etiquetaDe = (d: DiaProgramacion): string =>
  d ? ASPECTO_ESTADO[d].etiqueta : ASPECTO_VACIO.etiqueta

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

/** "2026-12" → "diciembre de 2026". */
export function nombreDelMes(anioMes: string): string {
  return `${MESES[Number(anioMes.slice(5, 7)) - 1]} de ${anioMes.slice(0, 4)}`
}

// Formatos de la vista del módulo reportes (sin reglas de negocio).
import { NOMBRES_DE_MES } from '@/domain/reportesAerocivil'

/** "2026-12" → "Diciembre de 2026". */
export function tituloDelMes(anioMes: string): string {
  return `${NOMBRES_DE_MES[Number(anioMes.slice(5, 7)) - 1]} de ${anioMes.slice(0, 4)}`
}

/** "2026-12" → "dic. 2026" para las tablas y barras compactas. */
export function mesCorto(anioMes: string): string {
  return `${NOMBRES_DE_MES[Number(anioMes.slice(5, 7)) - 1].slice(0, 3)} ${anioMes.slice(0, 4)}`
}

const MOMENTO = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Instante ISO → "05/12/2026, 21:40" en hora de Colombia. */
export const momentoParaMostrar = (iso: string): string => MOMENTO.format(new Date(iso))

/** Número con separador de miles y coma decimal (es-CO): 1234.5 → "1.234,5". */
export const numeroParaMostrar = (valor: number, decimales = 0): string =>
  valor.toLocaleString('es-CO', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })

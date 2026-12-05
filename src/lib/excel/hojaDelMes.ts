/**
 * Partes comunes de las hojas de mes de HORAS y de PROGRAMACIÓN: mes, año, periodo y la
 * cabecera de días (filas 5 a 9). Las celdas con fórmula conservan su fórmula y solo se
 * actualiza el valor guardado; Excel las recalcula al abrir. Prototipo: `dateRows`.
 */
import { diasDelMes } from '@/domain/horas'
import { finDelMes, NOMBRES_DE_MES, serialDeFecha } from '@/domain/reportesAerocivil'
import { letraDeColumna, type HojaExcel } from './libroExcel'

/** Abreviatura que da TEXT(fecha;"ddd") en Excel en español (domingo = 0). */
const DIAS_DE_LA_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const

/** Columna de cada día del mes en las hojas de mes: día 1 → B … día 31 → AF. */
export const columnaDelDia = (dia: number): string => letraDeColumna(1 + dia)

export function llenarFechasDelMes(hoja: HojaExcel, anioMes: string): void {
  const anio = Number(anioMes.slice(0, 4))
  const mes = Number(anioMes.slice(5, 7))
  const n = diasDelMes(anioMes)
  hoja.texto('B5', NOMBRES_DE_MES[mes - 1])
  hoja.numero('H5', anio)
  hoja.valorCalculado('C6', serialDeFecha(`${anioMes}-01`))
  hoja.valorCalculado('H6', serialDeFecha(finDelMes(anioMes)))
  for (let dia = 1; dia <= 31; dia++) {
    const columna = columnaDelDia(dia)
    if (dia <= n) {
      const fecha = `${anioMes}-${String(dia).padStart(2, '0')}`
      const semana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()
      hoja.valorCalculado(`${columna}9`, serialDeFecha(fecha))
      hoja.valorCalculado(`${columna}8`, DIAS_DE_LA_SEMANA[semana])
    } else {
      hoja.valorCalculado(`${columna}9`, '')
      hoja.valorCalculado(`${columna}8`, '')
    }
  }
}

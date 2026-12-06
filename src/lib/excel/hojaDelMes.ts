/**
 * Partes comunes de las hojas de mes de HORAS y de PROGRAMACIÓN: mes, año, periodo, la
 * cabecera de días (filas 5 a 9) y los domingos y festivos en rojo. Las celdas con fórmula
 * conservan su fórmula y solo se actualiza el valor guardado; Excel las recalcula al abrir.
 * Prototipo: `dateRows`.
 *
 * Domingos y festivos (Fase 7.3, decisión de Darío: «reglas de la plantilla»): los pinta el
 * formato condicional de la propia plantilla. La regla «dom» marca los domingos y la regla
 * COINCIDIR marca las fechas que están en la hoja de la lista de festivos. Aquí se escriben en
 * esa lista los festivos del año del reporte, se amplía el rango de la regla para que quepan
 * los 19 y se quita el rojo escrito a mano en algunos días de la plantilla de prueba.
 */
import type { Festivo } from '@/domain/festivos'
import { diasDelMes } from '@/domain/horas'
import type { MapaDeFestivos, MapaHojaDeMes } from '@/domain/plantillas'
import { finDelMes, NOMBRES_DE_MES, serialDeFecha } from '@/domain/reportesAerocivil'
import {
  ErrorDePlantilla,
  letraDeColumna,
  numeroDeColumna,
  type EstilosExcel,
  type HojaExcel,
  type LibroExcel,
} from './libroExcel'

/** Abreviatura que da TEXT(fecha;"ddd") en Excel en español (domingo = 0). */
const DIAS_DE_LA_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const

/** Letra de los días que tenían rojo fijo, si la plantilla no trae su gemelo negro. */
const LETRA_NEGRA = 'FF000000'

/** Columna de cada día del mes en las hojas de mes (en las plantillas: día 1 → B … 31 → AF). */
export const columnaDelDia = (mapa: MapaHojaDeMes, dia: number): string =>
  letraDeColumna(numeroDeColumna(mapa.fechas.columnaDelDia1) + dia - 1)

/**
 * Mes, año, periodo y cabecera de días. Las celdas de días con letra roja fija pasan al estilo
 * gemelo con letra no roja (mismo borde, relleno y fuente): el rojo lo ponen las reglas.
 */
export function llenarFechasDelMes(
  hoja: HojaExcel,
  anioMes: string,
  mapa: MapaHojaDeMes,
  estilos: EstilosExcel,
): void {
  const celdas = mapa.fechas
  const rojo = mapa.festivos.colorRojoDeLosDias
  const sinRojo = (ref: string): number | undefined => {
    const s = hoja.estilo(ref)
    if (s === null || estilos.colorDeLetra(s) !== rojo) return undefined
    return estilos.gemeloConColor(s, (color) => color !== rojo, LETRA_NEGRA)
  }
  const anio = Number(anioMes.slice(0, 4))
  const mes = Number(anioMes.slice(5, 7))
  const n = diasDelMes(anioMes)
  hoja.texto(celdas.mes, NOMBRES_DE_MES[mes - 1])
  hoja.numero(celdas.anio, anio)
  hoja.valorCalculado(celdas.desde, serialDeFecha(`${anioMes}-01`))
  hoja.valorCalculado(celdas.hasta, serialDeFecha(finDelMes(anioMes)))
  for (let dia = 1; dia <= 31; dia++) {
    const columna = columnaDelDia(mapa, dia)
    const fila = `${columna}${celdas.filaFecha}`
    const filaSemana = `${columna}${celdas.filaDiaDeLaSemana}`
    if (dia <= n) {
      const fecha = `${anioMes}-${String(dia).padStart(2, '0')}`
      const semana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()
      hoja.valorCalculado(fila, serialDeFecha(fecha), sinRojo(fila))
      hoja.valorCalculado(filaSemana, DIAS_DE_LA_SEMANA[semana], sinRojo(filaSemana))
    } else {
      hoja.valorCalculado(fila, '', sinRojo(fila))
      hoja.valorCalculado(filaSemana, '', sinRojo(filaSemana))
    }
  }
}

/** Referencia absoluta a la lista en una fórmula: 'LISTA '!$B$2:$B$18. */
const referenciaALaLista = (f: MapaDeFestivos, primera: number, ultima: number): string => {
  const col = f.columnaDeLaLista
  return `'${f.hojaDeLaLista}'!$${col}$${primera}:$${col}$${ultima}`
}

/**
 * Amplía el rango de la lista en la regla COINCIDIR de la hoja de mes (en la plantilla de
 * prueba llega hasta la fila 18: no caben los 19 festivos).
 */
export function ampliarReglaDeFestivos(
  hoja: HojaExcel,
  nombreHoja: string,
  f: MapaDeFestivos,
): void {
  const prefijo = `'${f.hojaDeLaLista}'!$${f.columnaDeLaLista}$`
  const nuevo = referenciaALaLista(f, f.primeraFilaDeLaLista, f.ultimaFilaDeLaLista)
  let encontrada = false
  hoja.cambiarFormulasCondicionales((formula) => {
    const inicio = formula.indexOf(prefijo)
    if (inicio < 0) return formula
    // El rango termina en la última fila: $B$<n>:$B$<m>.
    const resto = formula.slice(inicio + prefijo.length)
    const m = /^(\d+):\$[A-Z]+\$(\d+)/.exec(resto)
    if (!m) return formula
    encontrada = true
    const viejo = referenciaALaLista(f, Number(m[1]), Number(m[2]))
    return formula.split(viejo).join(nuevo)
  })
  if (!encontrada) {
    throw new ErrorDePlantilla(
      `La hoja «${nombreHoja}» no tiene la regla de festivos con la lista «${f.hojaDeLaLista}».`,
    )
  }
}

/**
 * Escribe los festivos (fechas de Excel, con el formato de la primera fila) en la hoja de la
 * lista y vacía las demás filas de esa columna: no queda nada de la lista vieja de la plantilla.
 */
export async function escribirListaDeFestivos(
  libro: LibroExcel,
  f: MapaDeFestivos,
  festivos: readonly Festivo[],
): Promise<void> {
  const capacidad = f.ultimaFilaDeLaLista - f.primeraFilaDeLaLista + 1
  if (festivos.length > capacidad) {
    throw new ErrorDePlantilla(
      `La lista «${f.hojaDeLaLista}» tiene ${capacidad} filas y hay ${festivos.length} festivos.`,
    )
  }
  const hoja = await libro.hoja(f.hojaDeLaLista)
  const col = f.columnaDeLaLista
  const estilo = hoja.estilo(`${col}${f.primeraFilaDeLaLista}`) ?? undefined
  for (let fila = f.primeraFilaDeLaLista; ; fila++) {
    const ref = `${col}${fila}`
    const festivo = festivos[fila - f.primeraFilaDeLaLista]
    if (festivo) hoja.numero(ref, serialDeFecha(festivo.fecha), estilo)
    else if (fila <= f.ultimaFilaDeLaLista || hoja.existe(ref)) hoja.vaciar(ref)
    else break
  }
}

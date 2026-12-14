/**
 * Horas acumuladas por tripulante y periodo (día, quincena, mes, trimestre, año).
 * Reglas del prototipo (fh, hAgg, hCalc, hrs, dim y fillHoras de
 * docs/legacy/reportes_vuelo.html) y ADR-0003. Todo en minutos enteros; las fechas son
 * fechas de calendario "YYYY-MM-DD" ya expresadas en hora de Colombia.
 */

/** Datos de un vuelo que cuentan para las horas del tripulante. */
export interface VueloParaHoras {
  /** Fecha del vuelo. Todo su tiempo cuenta en este día, aunque cruce la medianoche. */
  fecha: string
  pilotoId: string
  copilotoId: string | null
  /** Tiempo total (encendido → apagado): base de horas confirmada (ADR-0002, decisión 1). */
  tiempoTotalMin: number
  /**
   * Vuelo externo (Fase 9.3b, ADR-0021): cuenta en las horas y la fatiga del tripulante, pero no
   * hace que su mes cuente como «mes con vuelos» para la regla de las horas importadas (propuesta
   * de Claude Code, aceptada por Darío al aprobar la migración, 14-dic-2026: las importadas vienen
   * del Excel de la compañía y no lo incluyen).
   */
  externo?: boolean
}

/** Minutos de un día importados de Excel (tabla horas_importadas). */
export interface HorasImportadasDia {
  tripulanteId: string
  fecha: string
  minutos: number
}

export interface RegistroHoras {
  fecha: string
  minutos: number
  origen: 'vuelo' | 'importada'
}

export interface AcumuladosHoras {
  dia: number
  quincena: number
  mes: number
  trimestre: number
  anio: number
}

const PATRON_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/
const PATRON_MES = /^(\d{4})-(\d{2})$/

/** Días del mes "YYYY-MM" (febrero bisiesto incluido). Prototipo: `dim()`. */
export function diasDelMes(anioMes: string): number {
  const partes = PATRON_MES.exec(anioMes)
  if (!partes) throw new RangeError(`Mes inválido: "${anioMes}" (se espera "YYYY-MM").`)
  const anio = Number(partes[1])
  const mes = Number(partes[2])
  if (mes < 1 || mes > 12) throw new RangeError(`Mes inválido: "${anioMes}".`)
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate()
}

export interface PartesFecha {
  anio: number
  mes: number
  dia: number
}

export function partesDeFecha(fecha: string): PartesFecha {
  const p = PATRON_FECHA.exec(fecha)
  if (!p) throw new RangeError(`Fecha inválida: "${fecha}" (se espera "YYYY-MM-DD").`)
  const anio = Number(p[1])
  const mes = Number(p[2])
  const dia = Number(p[3])
  if (mes < 1 || mes > 12 || dia < 1 || dia > diasDelMes(`${p[1]}-${p[2]}`)) {
    throw new RangeError(`Fecha inválida: "${fecha}".`)
  }
  return { anio, mes, dia }
}

/** Índice de mes continuo (año × 12 + mes) para comparar meses entre años. */
function indiceDeMes({ anio, mes }: PartesFecha): number {
  return anio * 12 + (mes - 1)
}

/**
 * Registros de horas de un tripulante (como piloto o como copiloto): sus vuelos con el
 * tiempo total, más las horas importadas de Excel SOLO de los meses en que no tiene
 * ningún vuelo de la compañía registrado (los vuelos externos suman, pero no cuentan para
 * esta regla). Prototipo: `fh()` + `hAgg()`.
 */
export function registrosDeHoras(
  tripulanteId: string,
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
): RegistroHoras[] {
  const propios = vuelos.filter((v) => v.pilotoId === tripulanteId || v.copilotoId === tripulanteId)
  const mesesConVuelos = new Set(propios.filter((v) => !v.externo).map((v) => v.fecha.slice(0, 7)))
  const registros: RegistroHoras[] = propios.map((v) => ({
    fecha: v.fecha,
    minutos: v.tiempoTotalMin,
    origen: 'vuelo',
  }))
  for (const h of importadas) {
    if (h.tripulanteId !== tripulanteId || h.minutos === 0) continue
    if (mesesConVuelos.has(h.fecha.slice(0, 7))) continue
    registros.push({ fecha: h.fecha, minutos: h.minutos, origen: 'importada' })
  }
  return registros
}

/**
 * Acumulados a una fecha de referencia. Prototipo: `hCalc()`.
 * - Día: la fecha de referencia.
 * - Quincena: 1–15 si el día de referencia es ≤ 15; si no, 16 a fin de mes.
 * - Mes: mes calendario. Trimestre: el mes de referencia y los 2 anteriores (cruza años).
 * - Año: año calendario.
 */
export function acumularHoras(
  registros: readonly RegistroHoras[],
  fechaReferencia: string,
): AcumuladosHoras {
  const ref = partesDeFecha(fechaReferencia)
  const indiceRef = indiceDeMes(ref)
  const acumulados: AcumuladosHoras = { dia: 0, quincena: 0, mes: 0, trimestre: 0, anio: 0 }

  for (const r of registros) {
    const f = partesDeFecha(r.fecha)
    const indice = indiceDeMes(f)
    const mismoMes = indice === indiceRef
    if (mismoMes && f.dia === ref.dia) acumulados.dia += r.minutos
    if (mismoMes && (ref.dia <= 15 ? f.dia <= 15 : f.dia > 15)) acumulados.quincena += r.minutos
    if (mismoMes) acumulados.mes += r.minutos
    if (indice <= indiceRef && indice >= indiceRef - 2) acumulados.trimestre += r.minutos
    if (f.anio === ref.anio) acumulados.anio += r.minutos
  }
  return acumulados
}

/** Minutos de cada día del mes "YYYY-MM" (índice 0 = día 1). Prototipo: `hrs()`. */
export function minutosPorDia(registros: readonly RegistroHoras[], anioMes: string): number[] {
  const dias = Array<number>(diasDelMes(anioMes)).fill(0)
  for (const r of registros) {
    if (!r.fecha.startsWith(`${anioMes}-`)) continue
    dias[partesDeFecha(r.fecha).dia - 1] += r.minutos
  }
  return dias
}

function sumar(valores: readonly number[], desde: number, hasta: number): number {
  return valores.slice(desde, hasta).reduce((total, v) => total + v, 0)
}

/** Quincena 1 (días 1–15) y quincena 2 (16 a fin de mes) de un mes. */
export function quincenasDelMes(minutosDelMes: readonly number[]): [number, number] {
  return [sumar(minutosDelMes, 0, 15), sumar(minutosDelMes, 15, minutosDelMes.length)]
}

/**
 * Semanas del reporte de horas: 1 = días 1–7, 2 = 8–14, 3 = 15–21, 4 = 22 a fin de mes.
 * Prototipo: `fillHoras()`, `W=[[0,7],[7,14],[14,21],[21,n]]`.
 */
export function semanasDelMes(minutosDelMes: readonly number[]): [number, number, number, number] {
  const n = minutosDelMes.length
  return [
    sumar(minutosDelMes, 0, 7),
    sumar(minutosDelMes, 7, 14),
    sumar(minutosDelMes, 14, 21),
    sumar(minutosDelMes, 21, n),
  ]
}

/** ¿Es una fecha real "AAAA-MM-DD"? (para validar la fecha de referencia que escribe el usuario). */
export function esFechaValida(fecha: string): boolean {
  try {
    partesDeFecha(fecha)
    return true
  } catch {
    return false
  }
}

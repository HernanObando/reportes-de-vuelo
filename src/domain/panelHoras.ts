/**
 * Panel de horas de un tripulante (Fase 5.1, ADR-0007): periodos con sus rangos de fechas,
 * resumen frente a los límites, historial del año, días sobre el límite diario y tiempo por
 * aeronave. Referencia del prototipo: `hCalc()` y `horasPanel()` de docs/legacy/reportes_vuelo.html.
 *
 * Todo se calcula con las mismas funciones de horas.ts y limites.ts; las horas son el tiempo
 * total (encendido → apagado), minutos enteros. Las horas importadas de Excel siguen la regla
 * de `fh()`: no cuentan en un mes en el que el tripulante tiene vuelos registrados.
 */
import {
  acumularHoras,
  diasDelMes,
  minutosPorDia,
  partesDeFecha,
  registrosDeHoras,
  type AcumuladosHoras,
  type HorasImportadasDia,
  type RegistroHoras,
  type VueloParaHoras,
} from './horas'
import {
  evaluarLimite,
  evaluarLimites,
  LIMITES_MIN,
  nivelDeFatiga,
  type EvaluacionLimite,
  type NivelFatiga,
  type PeriodoLimite,
} from './limites'
import type { VueloExternoParaHoras } from './vuelosExternos'

/** Vuelo con lo necesario para el panel: horas y aeronave. */
export interface VueloParaPanel extends VueloParaHoras {
  aeronaveId: string
  tiempoVueloMin: number
}

export interface RangoFechas {
  /** "AAAA-MM-DD", incluida. */
  desde: string
  /** "AAAA-MM-DD", incluida. */
  hasta: string
}

const dos = (n: number): string => String(n).padStart(2, '0')
const fecha = (anio: number, mes: number, dia: number): string => `${anio}-${dos(mes)}-${dos(dia)}`

/**
 * Rango de fechas de cada periodo para una fecha de referencia (mismas reglas que
 * `acumularHoras`): día; quincena 1–15 o 16–fin de mes; mes; trimestre (el mes y los 2
 * anteriores, cruza años); año calendario.
 */
export function rangosDePeriodos(referencia: string): Record<PeriodoLimite, RangoFechas> {
  const { anio, mes, dia } = partesDeFecha(referencia)
  const ultimo = diasDelMes(`${anio}-${dos(mes)}`)
  const indiceInicio = anio * 12 + (mes - 1) - 2
  const inicioTrimestre = fecha(Math.floor(indiceInicio / 12), (indiceInicio % 12) + 1, 1)
  return {
    dia: { desde: referencia, hasta: referencia },
    quincena:
      dia <= 15
        ? { desde: fecha(anio, mes, 1), hasta: fecha(anio, mes, 15) }
        : { desde: fecha(anio, mes, 16), hasta: fecha(anio, mes, ultimo) },
    mes: { desde: fecha(anio, mes, 1), hasta: fecha(anio, mes, ultimo) },
    trimestre: { desde: inicioTrimestre, hasta: fecha(anio, mes, ultimo) },
    anio: { desde: fecha(anio, 1, 1), hasta: fecha(anio, 12, 31) },
  }
}

/** ¿La fecha cae dentro del periodo de la fecha de referencia? */
export function perteneceAlPeriodo(
  fechaVuelo: string,
  periodo: PeriodoLimite,
  referencia: string,
): boolean {
  const { desde, hasta } = rangosDePeriodos(referencia)[periodo]
  return fechaVuelo >= desde && fechaVuelo <= hasta
}

/**
 * Fechas que hay que consultar para calcular todo a una referencia: desde el 1 de noviembre
 * del año anterior (el trimestre móvil de enero necesita noviembre y diciembre) hasta el fin
 * del año. Siempre son meses completos, que es lo que pide la regla de las horas importadas.
 */
export function ventanaDeHoras(referencia: string): RangoFechas {
  const { anio } = partesDeFecha(referencia)
  return { desde: fecha(anio - 1, 11, 1), hasta: fecha(anio, 12, 31) }
}

export interface ResumenHoras {
  registros: RegistroHoras[]
  acumulados: AcumuladosHoras
  /** Los 5 límites en el orden de PERIODOS. */
  evaluaciones: EvaluacionLimite[]
  /** El límite más exigido. */
  nivel: NivelFatiga
}

/**
 * Horas de un tripulante frente a sus 5 límites a una fecha. Es la misma cuenta que usan el
 * panel y el control de horas de Dirección, para que sus cifras coincidan siempre.
 */
export function resumenDeHoras(
  tripulanteId: string,
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  referencia: string,
): ResumenHoras {
  const registros = registrosDeHoras(tripulanteId, vuelos, importadas)
  const acumulados = acumularHoras(registros, referencia)
  const evaluaciones = evaluarLimites(acumulados)
  return { registros, acumulados, evaluaciones, nivel: nivelDeFatiga(evaluaciones) }
}

export interface MesDelHistorial {
  /** "AAAA-MM". */
  mes: string
  minutos: number
  /** Frente al límite del mes (90 h). */
  evaluacion: EvaluacionLimite
  /** Trimestre móvil: este mes y los dos anteriores (puede incluir meses del año anterior). */
  trimestreMin: number
  /** Frente al límite del trimestre (270 h). */
  evaluacionTrimestre: EvaluacionLimite
}

export interface DiaSobreLimite {
  fecha: string
  minutos: number
}

export interface PanelHoras extends ResumenHoras {
  referencia: string
  /** Los 12 meses del año de la referencia. */
  meses: MesDelHistorial[]
  /** Días del mes de la referencia que pasaron de 9 h (límite diario). */
  diasSobreLimite: DiaSobreLimite[]
}

export function calcularPanelHoras(
  tripulanteId: string,
  vuelos: readonly VueloParaHoras[],
  importadas: readonly HorasImportadasDia[],
  referencia: string,
): PanelHoras {
  const resumen = resumenDeHoras(tripulanteId, vuelos, importadas, referencia)
  const { anio, mes } = partesDeFecha(referencia)

  // Índice 0 = noviembre del año anterior, 2 = enero, 13 = diciembre (para el trimestre móvil).
  const porMes = Array<number>(14).fill(0)
  for (const r of resumen.registros) {
    const f = partesDeFecha(r.fecha)
    const i = (f.anio - anio) * 12 + f.mes + 1
    if (i >= 0 && i < 14) porMes[i] += r.minutos
  }
  const meses = Array.from({ length: 12 }, (_, m): MesDelHistorial => {
    const minutos = porMes[m + 2]
    const trimestreMin = porMes[m] + porMes[m + 1] + minutos
    return {
      mes: `${anio}-${dos(m + 1)}`,
      minutos,
      evaluacion: evaluarLimite('mes', minutos),
      trimestreMin,
      evaluacionTrimestre: evaluarLimite('trimestre', trimestreMin),
    }
  })

  const anioMes = `${anio}-${dos(mes)}`
  const diasSobreLimite: DiaSobreLimite[] = []
  minutosPorDia(resumen.registros, anioMes).forEach((minutos, i) => {
    if (minutos > LIMITES_MIN.dia)
      diasSobreLimite.push({ fecha: `${anioMes}-${dos(i + 1)}`, minutos })
  })

  return { ...resumen, referencia, meses, diasSobreLimite }
}

export interface TiempoDeAeronave {
  /** null: horas importadas de Excel o vuelos externos, que no son de una aeronave de la flota. */
  aeronaveId: string | null
  /** Matrícula escrita a mano de los vuelos externos (Fase 9.3b); null en las demás filas. */
  matriculaExterna: string | null
  totalMin: number
  /** Tiempo de vuelo (despegue → aterrizaje); null en las horas importadas y en los externos. */
  vueloMin: number | null
}

export interface TiempoPorAeronave {
  filas: TiempoDeAeronave[]
  totalMin: number
  vueloMin: number
}

/**
 * Tiempo volado por el tripulante en cada aeronave dentro de un periodo de la referencia:
 * tiempo total y tiempo de vuelo. Las horas importadas (con la regla de `fh()`) van en una
 * fila aparte, sin aeronave y sin tiempo de vuelo. Orden: más tiempo total primero. Los vuelos
 * externos (Fase 9.3b), si se pasan, van después en una fila por matrícula, sin tiempo de vuelo
 * (no se reporta despegue ni aterrizaje): así el total coincide con el de sus horas.
 */
export function tiempoPorAeronave(
  tripulanteId: string,
  vuelos: readonly VueloParaPanel[],
  importadas: readonly HorasImportadasDia[],
  periodo: PeriodoLimite,
  referencia: string,
  externos: readonly VueloExternoParaHoras[] = [],
): TiempoPorAeronave {
  const porAeronave = new Map<string, { aeronaveId: string; totalMin: number; vueloMin: number }>()
  for (const v of vuelos) {
    if (v.pilotoId !== tripulanteId && v.copilotoId !== tripulanteId) continue
    if (!perteneceAlPeriodo(v.fecha, periodo, referencia)) continue
    const fila = porAeronave.get(v.aeronaveId) ?? {
      aeronaveId: v.aeronaveId,
      totalMin: 0,
      vueloMin: 0,
    }
    fila.totalMin += v.tiempoTotalMin
    fila.vueloMin += v.tiempoVueloMin
    porAeronave.set(v.aeronaveId, fila)
  }
  const filas: TiempoDeAeronave[] = [...porAeronave.values()]
    .sort((a, b) => b.totalMin - a.totalMin || a.aeronaveId.localeCompare(b.aeronaveId))
    .map((f) => ({ ...f, matriculaExterna: null }))

  const minutosImportados = registrosDeHoras(tripulanteId, vuelos, importadas)
    .filter((r) => r.origen === 'importada' && perteneceAlPeriodo(r.fecha, periodo, referencia))
    .reduce((suma, r) => suma + r.minutos, 0)
  if (minutosImportados > 0) {
    filas.push({
      aeronaveId: null,
      matriculaExterna: null,
      totalMin: minutosImportados,
      vueloMin: null,
    })
  }

  const porMatricula = new Map<string, number>()
  for (const e of externos) {
    if (e.tripulanteId !== tripulanteId) continue
    if (!perteneceAlPeriodo(e.fecha, periodo, referencia)) continue
    porMatricula.set(e.matricula, (porMatricula.get(e.matricula) ?? 0) + e.tiempoTotalMin)
  }
  const deExternos = [...porMatricula.entries()]
    .sort(([ma, a], [mb, b]) => b - a || ma.localeCompare(mb))
    .map(([matricula, totalMin]) => ({
      aeronaveId: null,
      matriculaExterna: matricula,
      totalMin,
      vueloMin: null,
    }))
  filas.push(...deExternos)

  return {
    filas,
    totalMin: filas.reduce((suma, f) => suma + f.totalMin, 0),
    vueloMin: filas.reduce((suma, f) => suma + (f.vueloMin ?? 0), 0),
  }
}

export interface TiempoDeLaFlota {
  filas: { aeronaveId: string; totalMin: number; vueloMin: number }[]
  totalMin: number
  vueloMin: number
}

/**
 * Tiempo de cada aeronave de la flota en un periodo (Fase 9.2b, paridad F7). Cada vuelo cuenta
 * una sola vez, tenga o no copiloto; las horas importadas no traen aeronave y no entran.
 * Orden: más tiempo total primero.
 */
export function tiempoDeLaFlota(
  vuelos: readonly VueloParaPanel[],
  periodo: PeriodoLimite,
  referencia: string,
): TiempoDeLaFlota {
  const porAeronave = new Map<string, TiempoDeLaFlota['filas'][number]>()
  for (const v of vuelos) {
    if (!perteneceAlPeriodo(v.fecha, periodo, referencia)) continue
    const fila = porAeronave.get(v.aeronaveId) ?? {
      aeronaveId: v.aeronaveId,
      totalMin: 0,
      vueloMin: 0,
    }
    fila.totalMin += v.tiempoTotalMin
    fila.vueloMin += v.tiempoVueloMin
    porAeronave.set(v.aeronaveId, fila)
  }
  const filas = [...porAeronave.values()].sort(
    (a, b) => b.totalMin - a.totalMin || a.aeronaveId.localeCompare(b.aeronaveId),
  )
  return {
    filas,
    totalMin: filas.reduce((suma, f) => suma + f.totalMin, 0),
    vueloMin: filas.reduce((suma, f) => suma + f.vueloMin, 0),
  }
}

export interface FilaPilotoPorAeronave {
  tripulanteId: string
  nombre: string
  /** Tiempo total por aeronave (solo las que voló). */
  porAeronave: Record<string, number>
  importadoMin: number
  totalMin: number
}

/**
 * Tabla piloto × aeronave de un periodo, con la misma cuenta de `tiempoPorAeronave`. Solo
 * salen los tripulantes con tiempo en el periodo, por nombre.
 */
export function pilotosPorAeronave(
  tripulantes: readonly { id: string; nombre: string }[],
  vuelos: readonly VueloParaPanel[],
  importadas: readonly HorasImportadasDia[],
  periodo: PeriodoLimite,
  referencia: string,
): FilaPilotoPorAeronave[] {
  const filas: FilaPilotoPorAeronave[] = []
  for (const t of tripulantes) {
    const tiempos = tiempoPorAeronave(t.id, vuelos, importadas, periodo, referencia)
    if (tiempos.totalMin === 0) continue
    const porAeronave: Record<string, number> = {}
    let importadoMin = 0
    // Sin vuelos externos: esta tabla es de la flota (Fase 9.3b, decisión de Darío, 14-dic-2026).
    for (const f of tiempos.filas) {
      if (f.aeronaveId === null) importadoMin = f.totalMin
      else porAeronave[f.aeronaveId] = f.totalMin
    }
    filas.push({
      tripulanteId: t.id,
      nombre: t.nombre,
      porAeronave,
      importadoMin,
      totalMin: tiempos.totalMin,
    })
  }
  return filas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

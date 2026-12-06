import { describe, expect, it } from 'vitest'
import type { VueloParaEstadistica } from './cartas'
import {
  comparacionDeMeses,
  detalleDelMes,
  inicioDeLaComparacion,
  maximoDeSerie,
  mesesHasta,
} from './estadisticas'
import type { VueloParaHoras } from './horas'

const vuelo = (fecha: string, total: number, vueloMin = total - 10): VueloParaEstadistica => ({
  fecha,
  aeronaveId: 'a1',
  pilotoId: 'p1',
  copilotoId: null,
  tiempoTotalMin: total,
  tiempoVueloMin: vueloMin,
  tiempoVisualMin: null,
  tiempoInstrumentosMin: null,
  tipoVuelo: null,
})

describe('mesesHasta', () => {
  it('da 12 meses terminando en el elegido, del más antiguo al más reciente', () => {
    const meses = mesesHasta('2026-12')
    expect(meses).toHaveLength(12)
    expect(meses[0]).toBe('2026-01')
    expect(meses[11]).toBe('2026-12')
  })
  it('cruza el cambio de año', () => {
    const meses = mesesHasta('2026-03')
    expect(meses[0]).toBe('2025-04')
    expect(meses[8]).toBe('2025-12')
    expect(meses[9]).toBe('2026-01')
  })
  it('acepta otra cantidad', () => {
    expect(mesesHasta('2026-01', 2)).toEqual(['2025-12', '2026-01'])
  })
  it('rechaza un mes inválido', () => {
    expect(() => mesesHasta('2026-13')).toThrow(RangeError)
    expect(() => mesesHasta('hoy')).toThrow(RangeError)
  })
  it('el inicio de la comparación es el día 1 del mes más antiguo', () => {
    expect(inicioDeLaComparacion('2026-03')).toBe('2025-04-01')
  })
})

describe('comparacionDeMeses', () => {
  it('suma vuelos y tiempos por mes y deja en cero los meses vacíos', () => {
    const vuelos = [
      vuelo('2026-12-02', 60),
      vuelo('2026-12-20', 90, 80),
      vuelo('2026-10-05', 30, 25),
      vuelo('2024-01-05', 500), // fuera de la ventana
    ]
    const c = comparacionDeMeses(vuelos, '2026-12')
    expect(c).toHaveLength(12)
    expect(c[11]).toEqual({
      anioMes: '2026-12',
      vuelos: 2,
      tiempoTotalMin: 150,
      tiempoVueloMin: 50 + 80,
    })
    expect(c[9]).toEqual({ anioMes: '2026-10', vuelos: 1, tiempoTotalMin: 30, tiempoVueloMin: 25 })
    expect(c[10]).toEqual({ anioMes: '2026-11', vuelos: 0, tiempoTotalMin: 0, tiempoVueloMin: 0 })
  })
})

describe('maximoDeSerie', () => {
  it('es el mayor valor y nunca menos de 1', () => {
    expect(maximoDeSerie([3, 9, 4])).toBe(9)
    expect(maximoDeSerie([0, 0])).toBe(1)
    expect(maximoDeSerie([])).toBe(1)
  })
})

describe('detalleDelMes', () => {
  const tripulantes = [
    { id: 'p2', nombre: 'Zuluaga' },
    { id: 'p1', nombre: 'Álvarez' },
    { id: 'p3', nombre: 'Sin horas' },
    { id: 'p4', nombre: 'Importado' },
  ]
  const v = (
    fecha: string,
    pilotoId: string,
    copilotoId: string | null,
    min: number,
  ): VueloParaHoras => ({ fecha, pilotoId, copilotoId, tiempoTotalMin: min })

  it('separa las quincenas, cuenta vuelos y días de vuelo y ordena por nombre', () => {
    const vuelos = [
      v('2026-12-01', 'p1', 'p2', 60),
      v('2026-12-01', 'p1', null, 30), // mismo día: un solo día de vuelo
      v('2026-12-15', 'p1', null, 45),
      v('2026-12-16', 'p2', 'p1', 120),
      v('2026-12-31', 'p1', null, 10),
      v('2026-11-30', 'p1', null, 999), // otro mes: no cuenta
    ]
    const filas = detalleDelMes(tripulantes, vuelos, [], '2026-12')
    expect(filas.map((f) => f.nombre)).toEqual(['Álvarez', 'Zuluaga'])
    expect(filas[0]).toEqual({
      id: 'p1',
      nombre: 'Álvarez',
      quincena1Min: 60 + 30 + 45,
      quincena2Min: 120 + 10,
      mesMin: 265,
      vuelos: 5,
      diasDeVuelo: 4,
    })
    expect(filas[1]).toMatchObject({
      quincena1Min: 60,
      quincena2Min: 120,
      mesMin: 180,
      vuelos: 2,
      diasDeVuelo: 2,
    })
  })

  it('usa las horas importadas solo cuando el mes no tiene vuelos, sin contar vuelos', () => {
    const importadas = [
      { tripulanteId: 'p4', fecha: '2026-12-10', minutos: 100 },
      { tripulanteId: 'p4', fecha: '2026-12-20', minutos: 50 },
    ]
    const filas = detalleDelMes(tripulantes, [], importadas, '2026-12')
    expect(filas).toEqual([
      {
        id: 'p4',
        nombre: 'Importado',
        quincena1Min: 100,
        quincena2Min: 50,
        mesMin: 150,
        vuelos: 0,
        diasDeVuelo: 0,
      },
    ])
  })

  it('un vuelo sin tiempo igual cuenta como vuelo', () => {
    const filas = detalleDelMes(tripulantes, [v('2026-12-05', 'p3', null, 0)], [], '2026-12')
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject({ id: 'p3', mesMin: 0, vuelos: 1, diasDeVuelo: 1 })
  })

  it('sin movimiento no hay filas', () => {
    expect(detalleDelMes(tripulantes, [], [], '2026-12')).toEqual([])
  })
})

import {
  estadoDeUso,
  evaluarLimite,
  evaluarLimites,
  LIMITES_MIN,
  nivelDeFatiga,
  PERIODOS,
} from './limites'

describe('LIMITES_MIN', () => {
  it('día 9 h, quincena 50 h, mes 90 h, trimestre 270 h, año 1000 h', () => {
    expect(LIMITES_MIN).toEqual({
      dia: 540,
      quincena: 3000,
      mes: 5400,
      trimestre: 16200,
      anio: 60000,
    })
    expect(PERIODOS).toEqual(['dia', 'quincena', 'mes', 'trimestre', 'anio'])
  })
})

describe('estadoDeUso (verde < 50 %, ámbar 50–99 %, rojo ≥ 100 %)', () => {
  it.each([
    [0, 540, 'verde'],
    [269, 540, 'verde'], // 49,8 %
    [270, 540, 'ambar'], // exactamente 50 %
    [539, 540, 'ambar'], // 99,8 %
    [540, 540, 'rojo'], // exactamente 100 %
    [600, 540, 'rojo'],
    [1499, 3000, 'verde'],
    [1500, 3000, 'ambar'],
    [2999, 3000, 'ambar'],
    [3000, 3000, 'rojo'],
  ])('%i de %i → %s', (usado, limite, estado) => {
    expect(estadoDeUso(usado, limite)).toBe(estado)
  })
})

describe('evaluarLimite y evaluarLimites', () => {
  it('porcentaje sin redondear y límite por defecto del periodo', () => {
    expect(evaluarLimite('dia', 270)).toEqual({
      periodo: 'dia',
      usadoMin: 270,
      limiteMin: 540,
      porcentaje: 50,
      estado: 'ambar',
    })
  })

  it('evalúa los 5 límites en orden', () => {
    const e = evaluarLimites({ dia: 0, quincena: 1500, mes: 5400, trimestre: 100, anio: 60001 })
    expect(e.map((x) => [x.periodo, x.estado])).toEqual([
      ['dia', 'verde'],
      ['quincena', 'ambar'],
      ['mes', 'rojo'],
      ['trimestre', 'verde'],
      ['anio', 'rojo'],
    ])
  })
})

describe('nivelDeFatiga', () => {
  it('toma el límite más exigido entre los 5', () => {
    const nivel = nivelDeFatiga(
      evaluarLimites({ dia: 100, quincena: 1000, mes: 2000, trimestre: 13000, anio: 20000 }),
    )
    expect(nivel.periodo).toBe('trimestre') // 80,2 %
    expect(nivel.estado).toBe('ambar')
  })

  it('sin horas: verde con 0 %', () => {
    const nivel = nivelDeFatiga(
      evaluarLimites({ dia: 0, quincena: 0, mes: 0, trimestre: 0, anio: 0 }),
    )
    expect(nivel).toMatchObject({ periodo: 'dia', estado: 'verde', porcentaje: 0 })
  })

  it('empate exacto: gana el primero en el orden (día antes que quincena)', () => {
    const nivel = nivelDeFatiga(
      evaluarLimites({ dia: 270, quincena: 1500, mes: 0, trimestre: 0, anio: 0 }),
    )
    expect(nivel.periodo).toBe('dia')
    expect(nivel.porcentaje).toBe(50)
  })

  it('el año en rojo pone la fatiga en rojo aunque el resto esté verde', () => {
    const nivel = nivelDeFatiga(
      evaluarLimites({ dia: 0, quincena: 0, mes: 0, trimestre: 0, anio: 60000 }),
    )
    expect(nivel).toMatchObject({ periodo: 'anio', estado: 'rojo', porcentaje: 100 })
  })

  it('sin evaluaciones lanza error', () => {
    expect(() => nivelDeFatiga([])).toThrow(RangeError)
  })
})

describe('el estado se calcula con el valor exacto, no con el porcentaje mostrado', () => {
  // La pantalla muestra el porcentaje hacia abajo (Math.floor); el estado no depende de eso.
  it.each([
    [2699, 5400, 49.98, 'verde'], // se muestra 49 %: verde
    [2700, 5400, 50, 'ambar'], // exactamente 50 %
    [5399, 5400, 99.98, 'ambar'], // se muestra 99 %: sigue ámbar, no rojo
    [5400, 5400, 100, 'rojo'],
    [16199, 16200, 99.99, 'ambar'], // se muestra 99 %
    [59999, 60000, 99.998, 'ambar'], // se muestra 99 %
  ])('%i de %i (%s %%) → %s', (usado, limite, porcentaje, estado) => {
    const e = evaluarLimite('mes', usado, limite)
    expect(e.estado).toBe(estado)
    expect(e.porcentaje).toBeCloseTo(porcentaje, 2)
    expect(Math.floor(e.porcentaje)).toBeLessThan(estado === 'rojo' ? 101 : 100)
  })
})

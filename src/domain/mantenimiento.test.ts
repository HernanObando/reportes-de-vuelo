import {
  horasTotalesMin,
  INTERVALOS_SERVICIO_MIN,
  leerHorasYMinutos,
  situacionDeMantenimiento,
} from './mantenimiento'

describe('horasTotalesMin (acHours)', () => {
  it('iniciales + tiempo de vuelo; sin vuelos, las iniciales', () => {
    expect(horasTotalesMin({ horasInicialesMin: 75030 }, 0)).toBe(75030)
    expect(horasTotalesMin({ horasInicialesMin: 75030 }, 95)).toBe(75125)
  })
})

describe('situacionDeMantenimiento (acHours + vista de mantenimiento)', () => {
  const aeronave = { horasInicialesMin: 60000, servicioBaseMin: 60000, intervaloServicioMin: 3000 }

  it('intervalos de 50 y 100 h', () => expect(INTERVALOS_SERVICIO_MIN).toEqual([3000, 6000]))

  it('total = iniciales + tiempo de vuelo; desde servicio, restante y porcentaje', () => {
    expect(situacionDeMantenimiento(aeronave, 1200)).toEqual({
      totalMin: 61200,
      desdeServicioMin: 1200,
      restanteMin: 1800,
      porcentaje: 40,
      estado: 'verde',
    })
  })

  // Casos escritos a mano: la vista de mantenimiento (l. 146) arma HTML y no se puede aislar.
  it.each([
    [2700, 300, 'verde'], // restante = 10 % exacto → no es "menos del 10 %"
    [2701, 299, 'ambar'],
    [3000, 0, 'ambar'], // justo en el intervalo: aún no vencido
    [3001, -1, 'rojo'], // vencido
  ])('desde servicio %i min → restante %i → %s', (desde, restante, estado) => {
    const s = situacionDeMantenimiento(aeronave, desde)
    expect(s.restanteMin).toBe(restante)
    expect(s.estado).toBe(estado)
  })

  it('el porcentaje de la barra no pasa de 100', () => {
    expect(situacionDeMantenimiento(aeronave, 4500).porcentaje).toBe(100)
  })
})

describe('leerHorasYMinutos (hmIn, en minutos)', () => {
  it.each([
    ['1250:30', 75030],
    ['1250:5', 75005],
    [' 7:05 ', 425],
    ['0:00', 0],
    ['1250', 75000],
    ['', 0],
    ['1250:60', null],
    ['12.5', null],
    ['12,5', null],
    ['-3', null],
    ['abc', null],
  ])('%j → %j', (texto, esperado) => expect(leerHorasYMinutos(texto)).toBe(esperado))
  it('null o undefined = 0, como hmIn', () => {
    expect(leerHorasYMinutos(null)).toBe(0)
    expect(leerHorasYMinutos(undefined)).toBe(0)
  })
})

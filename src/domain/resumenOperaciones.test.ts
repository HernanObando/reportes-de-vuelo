import {
  aeronavesPorServicio,
  corteDelMes,
  peorEstadoDelMes,
  totalesDelMes,
  tripulantesEnAlerta,
} from './resumenOperaciones'

const vuelo = (fecha: string, pilotoId: string, total: number, deVuelo = total) => ({
  fecha,
  pilotoId,
  copilotoId: null,
  aeronaveId: 'av',
  tiempoTotalMin: total,
  tiempoVueloMin: deVuelo,
})

describe('totalesDelMes', () => {
  it('suma solo los vuelos del mes', () => {
    const vuelos = [
      vuelo('2026-04-30', 'ana', 100),
      vuelo('2026-05-01', 'ana', 60, 40),
      vuelo('2026-05-31', 'beto', 30, 20),
    ]
    expect(totalesDelMes(vuelos, '2026-05')).toEqual({
      vuelos: 2,
      tiempoTotalMin: 90,
      tiempoVueloMin: 60,
    })
    expect(totalesDelMes([], '2026-05')).toEqual({
      vuelos: 0,
      tiempoTotalMin: 0,
      tiempoVueloMin: 0,
    })
  })
})

describe('corteDelMes', () => {
  it('es hoy en el mes en curso y el último día en cualquier otro', () => {
    expect(corteDelMes('2026-05', '2026-05-20')).toBe('2026-05-20')
    expect(corteDelMes('2026-04', '2026-05-20')).toBe('2026-04-30')
    expect(corteDelMes('2028-02', '2026-05-20')).toBe('2028-02-29')
  })
})

describe('peorEstadoDelMes', () => {
  it('cuenta un día en rojo aunque al cierre del mes ya esté en verde', () => {
    const vuelos = [vuelo('2026-04-03', 'ana', 540)]
    expect(peorEstadoDelMes('ana', vuelos, [], '2026-04', '2026-04-30')).toBe('rojo')
  })

  it('no mira lo que pasó después del corte', () => {
    const vuelos = [vuelo('2026-05-25', 'ana', 540)]
    expect(peorEstadoDelMes('ana', vuelos, [], '2026-05', '2026-05-20')).toBe('verde')
  })

  it('el trimestre en ámbar cuenta aunque el mes no tenga horas', () => {
    const importadas = Array.from({ length: 28 }, (_, i) => ({
      tripulanteId: 'ana',
      fecha: `2026-03-${String(i + 1).padStart(2, '0')}`,
      minutos: 300,
    }))
    expect(peorEstadoDelMes('ana', [], importadas, '2026-05', '2026-05-31')).toBe('ambar')
  })
})

it('tripulantesEnAlerta cuenta a cada uno una sola vez, con su peor estado', () => {
  const vuelos = [
    vuelo('2026-05-02', 'ana', 300),
    vuelo('2026-05-10', 'ana', 540),
    vuelo('2026-05-10', 'beto', 300),
    vuelo('2026-05-10', 'caro', 60),
  ]
  expect(tripulantesEnAlerta(['ana', 'beto', 'caro'], vuelos, [], '2026-05', '2026-05-20')).toEqual(
    { ambar: 1, rojo: 1 },
  )
})

it('aeronavesPorServicio separa próximas y vencidas', () => {
  expect(aeronavesPorServicio(['verde', 'ambar', 'rojo', 'rojo'])).toEqual({
    proximo: 1,
    vencido: 2,
  })
})

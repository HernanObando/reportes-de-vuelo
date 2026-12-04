import {
  acumularHoras,
  diasDelMes,
  esFechaValida,
  minutosPorDia,
  quincenasDelMes,
  registrosDeHoras,
  semanasDelMes,
  type HorasImportadasDia,
  type RegistroHoras,
  type VueloParaHoras,
} from './horas'

const vuelo = (
  fecha: string,
  pilotoId: string,
  tiempoTotalMin: number,
  copilotoId: string | null = null,
): VueloParaHoras => ({ fecha, pilotoId, copilotoId, tiempoTotalMin })

const reg = (fecha: string, minutos: number): RegistroHoras => ({
  fecha,
  minutos,
  origen: 'vuelo',
})

describe('diasDelMes', () => {
  it.each([
    ['2026-01', 31],
    ['2026-02', 28],
    ['2028-02', 29],
    ['2100-02', 28],
    ['2000-02', 29],
    ['2026-04', 30],
    ['2026-12', 31],
  ])('%s tiene %i días', (mes, dias) => expect(diasDelMes(mes)).toBe(dias))

  it('rechaza meses inválidos', () => {
    expect(() => diasDelMes('2026-13')).toThrow(RangeError)
    expect(() => diasDelMes('2026-1')).toThrow(RangeError)
  })
})

describe('registrosDeHoras', () => {
  const vuelos = [
    vuelo('2026-03-10', 'p1', 120),
    vuelo('2026-03-12', 'p2', 60, 'p1'),
    vuelo('2026-03-15', 'p2', 45),
  ]

  it('suma los vuelos como piloto y como copiloto, con el tiempo total', () => {
    const r = registrosDeHoras('p1', vuelos, [])
    expect(r).toEqual([
      { fecha: '2026-03-10', minutos: 120, origen: 'vuelo' },
      { fecha: '2026-03-12', minutos: 60, origen: 'vuelo' },
    ])
  })

  it('las horas importadas de un mes con vuelos NO se suman (regla de fh)', () => {
    const importadas: HorasImportadasDia[] = [
      { tripulanteId: 'p1', fecha: '2026-03-01', minutos: 300 },
      { tripulanteId: 'p1', fecha: '2026-02-20', minutos: 200 },
    ]
    const r = registrosDeHoras('p1', vuelos, importadas)
    expect(r.filter((x) => x.origen === 'importada')).toEqual([
      { fecha: '2026-02-20', minutos: 200, origen: 'importada' },
    ])
  })

  it('un vuelo como copiloto también bloquea las importadas de ese mes', () => {
    const importadas: HorasImportadasDia[] = [
      { tripulanteId: 'p3', fecha: '2026-04-02', minutos: 90 },
    ]
    const r = registrosDeHoras('p3', [vuelo('2026-04-20', 'p2', 30, 'p3')], importadas)
    expect(r).toEqual([{ fecha: '2026-04-20', minutos: 30, origen: 'vuelo' }])
  })

  it('ignora importadas de otros tripulantes y días con 0 minutos', () => {
    const importadas: HorasImportadasDia[] = [
      { tripulanteId: 'otro', fecha: '2026-05-01', minutos: 100 },
      { tripulanteId: 'p1', fecha: '2026-05-02', minutos: 0 },
    ]
    expect(registrosDeHoras('p1', [], importadas)).toEqual([])
  })
})

describe('acumularHoras', () => {
  it('día, quincena 1, mes, trimestre y año a una fecha de referencia', () => {
    const r = [
      reg('2026-03-10', 100),
      reg('2026-03-10', 20),
      reg('2026-03-15', 30),
      reg('2026-03-16', 40),
      reg('2026-02-28', 50),
      reg('2026-01-05', 60),
      reg('2025-12-31', 70),
    ]
    expect(acumularHoras(r, '2026-03-10')).toEqual({
      dia: 120,
      quincena: 150, // 10 (120) + 15 (30); el 16 es de la quincena 2
      mes: 190,
      trimestre: 300, // enero, febrero y marzo de 2026
      anio: 300,
    })
  })

  it('quincena 2: día 16 hasta fin de mes', () => {
    const r = [reg('2026-03-15', 10), reg('2026-03-16', 20), reg('2026-03-31', 30)]
    expect(acumularHoras(r, '2026-03-16').quincena).toBe(50)
    expect(acumularHoras(r, '2026-03-31').quincena).toBe(50)
    expect(acumularHoras(r, '2026-03-15').quincena).toBe(10)
  })

  it('fin de mes y febrero bisiesto (29 de febrero de 2028)', () => {
    const r = [reg('2028-02-29', 90), reg('2028-02-16', 10), reg('2028-03-01', 5)]
    expect(acumularHoras(r, '2028-02-29')).toMatchObject({ dia: 90, quincena: 100, mes: 100 })
  })

  it('trimestre que cruza el año: enero 2026 = nov 2025 + dic 2025 + ene 2026', () => {
    const r = [
      reg('2025-10-31', 1),
      reg('2025-11-01', 10),
      reg('2025-12-31', 20),
      reg('2026-01-01', 30),
      reg('2026-02-01', 40),
    ]
    const a = acumularHoras(r, '2026-01-15')
    expect(a.trimestre).toBe(60)
    // Año calendario completo, como hCalc (x.d.startsWith(y)): incluye febrero de 2026 aunque
    // la referencia sea enero, y no incluye diciembre de 2025.
    expect(a.anio).toBe(70)
  })

  it('un vuelo que cruza la medianoche cuenta completo en su fecha', () => {
    const vuelos = [vuelo('2026-06-30', 'p1', 90)] // 23:30 → 01:00 del 1 de julio
    const r = registrosDeHoras('p1', vuelos, [])
    expect(acumularHoras(r, '2026-06-30').dia).toBe(90)
    expect(acumularHoras(r, '2026-07-01').dia).toBe(0)
    expect(acumularHoras(r, '2026-07-01').mes).toBe(0)
  })

  it('rechaza fechas inválidas', () => {
    expect(() => acumularHoras([], '2026/01/15')).toThrow(RangeError)
    expect(() => acumularHoras([], '2026-00-15')).toThrow(RangeError)
    expect(() => acumularHoras([], '2026-01-00')).toThrow(RangeError)
    expect(() => acumularHoras([], '2026-02-30')).toThrow(RangeError)
    expect(() => acumularHoras([reg('2026-13-01', 1)], '2026-01-01')).toThrow(RangeError)
  })
})

describe('minutosPorDia, quincenas y semanas', () => {
  const r = [
    reg('2026-03-01', 10),
    reg('2026-03-07', 5),
    reg('2026-03-31', 7),
    reg('2026-04-01', 99),
  ]

  it('minutosPorDia suma por día del mes e ignora otros meses', () => {
    const dias = minutosPorDia([...r, reg('2026-03-01', 2)], '2026-03')
    expect(dias).toHaveLength(31)
    expect(dias[0]).toBe(12)
    expect(dias[6]).toBe(5)
    expect(dias[30]).toBe(7)
    expect(dias.reduce((s, x) => s + x, 0)).toBe(24)
  })

  it('quincenasDelMes: 1–15 y 16 a fin de mes', () => {
    const dias = Array.from({ length: 31 }, (_, i) => i + 1)
    expect(quincenasDelMes(dias)).toEqual([120, 376])
  })

  it.each([
    // [días del mes, semanas esperadas con 1 minuto por día]
    [31, [7, 7, 7, 10]],
    [30, [7, 7, 7, 9]],
    [29, [7, 7, 7, 8]],
    [28, [7, 7, 7, 7]],
  ])('semanas de un mes de %i días: 1–7, 8–14, 15–21, 22–fin', (n, esperado) => {
    expect(semanasDelMes(Array<number>(n).fill(1))).toEqual(esperado)
  })

  it('semanas con minutos concretos (caso escrito a mano: fillHoras no se puede aislar)', () => {
    // Día 7 en la semana 1, día 8 en la 2, día 21 en la 3, día 22 y 31 en la 4.
    const dias = Array<number>(31).fill(0)
    dias[6] = 60
    dias[7] = 30
    dias[20] = 15
    dias[21] = 10
    dias[30] = 5
    expect(semanasDelMes(dias)).toEqual([60, 30, 15, 15])
  })
})

describe('esFechaValida', () => {
  it('acepta fechas reales y rechaza las demás', () => {
    expect(esFechaValida('2028-02-29')).toBe(true)
    expect(esFechaValida('2026-02-29')).toBe(false)
    expect(esFechaValida('2026-5-1')).toBe(false)
    expect(esFechaValida('')).toBe(false)
  })
})

import { acumularHoras, registrosDeHoras, type HorasImportadasDia } from './horas'
import {
  calcularPanelHoras,
  perteneceAlPeriodo,
  rangosDePeriodos,
  resumenDeHoras,
  pilotosPorAeronave,
  tiempoDeLaFlota,
  tiempoPorAeronave,
  ventanaDeHoras,
  type VueloParaPanel,
} from './panelHoras'
import { PERIODOS } from './limites'

const vuelo = (
  fecha: string,
  pilotoId: string,
  tiempoTotalMin: number,
  extra: Partial<VueloParaPanel> = {},
): VueloParaPanel => ({
  fecha,
  pilotoId,
  copilotoId: null,
  tiempoTotalMin,
  aeronaveId: 'av-900',
  tiempoVueloMin: tiempoTotalMin - 10,
  ...extra,
})

const importada = (tripulanteId: string, fecha: string, minutos: number): HorasImportadasDia => ({
  tripulanteId,
  fecha,
  minutos,
})

describe('rangosDePeriodos', () => {
  it('quincena 1, mes, trimestre y año', () => {
    expect(rangosDePeriodos('2026-05-10')).toEqual({
      dia: { desde: '2026-05-10', hasta: '2026-05-10' },
      quincena: { desde: '2026-05-01', hasta: '2026-05-15' },
      mes: { desde: '2026-05-01', hasta: '2026-05-31' },
      trimestre: { desde: '2026-03-01', hasta: '2026-05-31' },
      anio: { desde: '2026-01-01', hasta: '2026-12-31' },
    })
  })

  it('quincena 2 llega a fin de mes (febrero bisiesto)', () => {
    expect(rangosDePeriodos('2028-02-20').quincena).toEqual({
      desde: '2028-02-16',
      hasta: '2028-02-29',
    })
  })

  it('el día 15 es de la quincena 1 y el 16 de la 2', () => {
    expect(rangosDePeriodos('2026-05-15').quincena.hasta).toBe('2026-05-15')
    expect(rangosDePeriodos('2026-05-16').quincena.desde).toBe('2026-05-16')
  })

  it('el trimestre cruza el año', () => {
    expect(rangosDePeriodos('2026-01-20').trimestre).toEqual({
      desde: '2025-11-01',
      hasta: '2026-01-31',
    })
    expect(rangosDePeriodos('2026-02-20').trimestre.desde).toBe('2025-12-01')
    expect(rangosDePeriodos('2026-12-31').trimestre.desde).toBe('2026-10-01')
  })

  it('rechaza fechas inválidas', () => {
    expect(() => rangosDePeriodos('2026-02-30')).toThrow(RangeError)
  })
})

describe('perteneceAlPeriodo y ventanaDeHoras', () => {
  it('incluye los extremos y excluye lo de fuera', () => {
    expect(perteneceAlPeriodo('2026-05-01', 'mes', '2026-05-20')).toBe(true)
    expect(perteneceAlPeriodo('2026-05-31', 'mes', '2026-05-20')).toBe(true)
    expect(perteneceAlPeriodo('2026-04-30', 'mes', '2026-05-20')).toBe(false)
    expect(perteneceAlPeriodo('2026-06-01', 'mes', '2026-05-20')).toBe(false)
  })

  it('coincide con acumularHoras en todos los periodos', () => {
    const referencia = '2026-02-20'
    const fechas = [
      '2025-10-31',
      '2025-11-01',
      '2025-12-15',
      '2026-01-31',
      '2026-02-01',
      '2026-02-15',
      '2026-02-16',
      '2026-02-20',
      '2026-02-28',
      '2026-03-01',
      '2027-01-01',
    ]
    for (const periodo of PERIODOS) {
      for (const f of fechas) {
        const esperado = acumularHoras([{ fecha: f, minutos: 1, origen: 'vuelo' }], referencia)
        expect(perteneceAlPeriodo(f, periodo, referencia)).toBe(esperado[periodo] === 1)
      }
    }
  })

  it('la ventana va del 1 de noviembre del año anterior al fin del año', () => {
    expect(ventanaDeHoras('2026-02-10')).toEqual({ desde: '2025-11-01', hasta: '2026-12-31' })
    expect(ventanaDeHoras('2026-05-10')).toEqual({ desde: '2025-11-01', hasta: '2026-12-31' })
    expect(ventanaDeHoras('2027-12-31').desde).toBe('2026-11-01')
  })
})

describe('resumenDeHoras', () => {
  it('suma como piloto y copiloto y evalúa los 5 límites', () => {
    const vuelos = [
      vuelo('2026-05-10', 'ana', 300),
      vuelo('2026-05-10', 'beto', 120, { copilotoId: 'ana' }),
      vuelo('2026-05-10', 'beto', 999),
    ]
    const r = resumenDeHoras('ana', vuelos, [], '2026-05-10')
    expect(r.acumulados).toEqual({ dia: 420, quincena: 420, mes: 420, trimestre: 420, anio: 420 })
    expect(r.evaluaciones.map((e) => e.periodo)).toEqual(PERIODOS)
    expect(r.nivel.periodo).toBe('dia')
    expect(r.nivel.estado).toBe('ambar')
  })
})

describe('calcularPanelHoras', () => {
  it('historial de 12 meses con estado por mes y días sobre 9 h', () => {
    const vuelos = [
      vuelo('2026-01-05', 'ana', 5400),
      vuelo('2026-05-02', 'ana', 541),
      vuelo('2026-05-02', 'beto', 600, { copilotoId: 'ana' }),
      vuelo('2026-05-03', 'ana', 540),
      vuelo('2025-12-31', 'ana', 100),
    ]
    const p = calcularPanelHoras('ana', vuelos, [], '2026-05-20')
    expect(p.meses).toHaveLength(12)
    expect(p.meses[0]).toMatchObject({ mes: '2026-01', minutos: 5400 })
    expect(p.meses[0].evaluacion.estado).toBe('rojo')
    expect(p.meses[4]).toMatchObject({ mes: '2026-05', minutos: 1681 })
    expect(p.meses[1].minutos).toBe(0)
    expect(p.meses[1].evaluacion.estado).toBe('verde')
    expect(p.referencia).toBe('2026-05-20')
    // 541 + 600 = 1141 el día 2; el día 3 son exactamente 540 (no supera el límite).
    expect(p.diasSobreLimite).toEqual([{ fecha: '2026-05-02', minutos: 1141 }])
    expect(p.acumulados.anio).toBe(5400 + 1681)
  })

  it('las horas importadas no cuentan en meses con vuelos (regla de fh)', () => {
    const vuelos = [vuelo('2026-05-02', 'ana', 60)]
    const importadas = [
      importada('ana', '2026-05-05', 500),
      importada('ana', '2026-04-05', 300),
      importada('beto', '2026-04-06', 700),
    ]
    const p = calcularPanelHoras('ana', vuelos, importadas, '2026-05-20')
    expect(p.meses[3].minutos).toBe(300)
    expect(p.meses[4].minutos).toBe(60)
    expect(p.acumulados.trimestre).toBe(360)
    expect(p.acumulados).toEqual(
      acumularHoras(registrosDeHoras('ana', vuelos, importadas), '2026-05-20'),
    )
  })
})

describe('tiempoPorAeronave', () => {
  const vuelos = [
    vuelo('2026-05-02', 'ana', 100, { aeronaveId: 'av-900', tiempoVueloMin: 80 }),
    vuelo('2026-05-12', 'beto', 50, {
      aeronaveId: 'av-900',
      tiempoVueloMin: 40,
      copilotoId: 'ana',
    }),
    vuelo('2026-05-12', 'ana', 300, { aeronaveId: 'av-901', tiempoVueloMin: 280 }),
    vuelo('2026-05-13', 'ana', 300, { aeronaveId: 'av-800', tiempoVueloMin: 250 }),
    vuelo('2026-04-30', 'ana', 999, { aeronaveId: 'av-900' }),
    vuelo('2026-05-13', 'beto', 999, { aeronaveId: 'av-900' }),
  ]

  it('agrupa por aeronave en el mes, de más a menos tiempo y desempata por aeronave', () => {
    const r = tiempoPorAeronave('ana', vuelos, [], 'mes', '2026-05-20')
    expect(r.filas).toEqual([
      { aeronaveId: 'av-800', totalMin: 300, vueloMin: 250 },
      { aeronaveId: 'av-901', totalMin: 300, vueloMin: 280 },
      { aeronaveId: 'av-900', totalMin: 150, vueloMin: 120 },
    ])
    expect(r.totalMin).toBe(750)
    expect(r.vueloMin).toBe(650)
  })

  it('respeta el periodo elegido', () => {
    expect(tiempoPorAeronave('ana', vuelos, [], 'dia', '2026-05-12').totalMin).toBe(350)
    expect(tiempoPorAeronave('ana', vuelos, [], 'quincena', '2026-05-14').totalMin).toBe(750)
    expect(tiempoPorAeronave('ana', vuelos, [], 'anio', '2026-05-14').totalMin).toBe(1749)
  })

  it('añade las horas importadas sin aeronave solo si el mes no tiene vuelos', () => {
    const importadas = [importada('ana', '2026-03-10', 200), importada('ana', '2026-05-10', 500)]
    const r = tiempoPorAeronave('ana', vuelos, importadas, 'trimestre', '2026-05-20')
    expect(r.filas.at(-1)).toEqual({ aeronaveId: null, totalMin: 200, vueloMin: null })
    expect(r.totalMin).toBe(999 + 750 + 200)
    expect(r.vueloMin).toBe(650 + 999 - 10 + 0)
  })

  it('sin vuelos ni horas devuelve ceros', () => {
    expect(tiempoPorAeronave('nadie', vuelos, [], 'mes', '2026-05-20')).toEqual({
      filas: [],
      totalMin: 0,
      vueloMin: 0,
    })
  })
})

describe('trimestre móvil mes a mes', () => {
  it('suma cada mes con los dos anteriores, también los del año anterior', () => {
    const vuelos = [
      vuelo('2025-10-31', 'ana', 1000), // fuera de todos los trimestres de 2026
      vuelo('2025-11-15', 'ana', 100),
      vuelo('2025-12-15', 'ana', 200),
      vuelo('2026-01-10', 'ana', 300),
      vuelo('2026-04-10', 'ana', 400),
      vuelo('2027-01-01', 'ana', 5000),
    ]
    const m = calcularPanelHoras('ana', vuelos, [], '2026-05-20').meses
    expect(m.map((x) => x.trimestreMin)).toEqual([600, 500, 300, 400, 400, 400, 0, 0, 0, 0, 0, 0])
  })

  it('coincide con el trimestre del resumen en el mes de la referencia', () => {
    const vuelos = [vuelo('2026-03-10', 'ana', 700), vuelo('2026-05-02', 'ana', 300)]
    const importadas = [importada('ana', '2026-04-05', 90)]
    const p = calcularPanelHoras('ana', vuelos, importadas, '2026-05-20')
    expect(p.meses[4].trimestreMin).toBe(p.acumulados.trimestre)
    expect(p.meses[4].trimestreMin).toBe(1090)
    expect(p.meses[4].evaluacionTrimestre.limiteMin).toBe(16200)
  })
})

describe('horas por aeronave de la flota (F7)', () => {
  const vuelos = [
    vuelo('2026-05-02', 'ana', 60, { copilotoId: 'beto' }),
    vuelo('2026-05-03', 'beto', 100, { aeronaveId: 'av-901' }),
    vuelo('2026-04-30', 'ana', 500),
  ]
  const tripulantes = [
    { id: 'beto', nombre: 'Beto' },
    { id: 'ana', nombre: 'Ana' },
    { id: 'caro', nombre: 'Caro' },
  ]

  it('cuenta cada vuelo una vez, solo en el periodo, y ordena por tiempo total', () => {
    expect(tiempoDeLaFlota(vuelos, 'mes', '2026-05-20')).toEqual({
      filas: [
        { aeronaveId: 'av-901', totalMin: 100, vueloMin: 90 },
        { aeronaveId: 'av-900', totalMin: 60, vueloMin: 50 },
      ],
      totalMin: 160,
      vueloMin: 140,
    })
    expect(tiempoDeLaFlota(vuelos, 'dia', '2026-05-20').filas).toEqual([])
  })

  it('a igual tiempo total, ordena las aeronaves por id', () => {
    const empatados = [
      vuelo('2026-05-02', 'ana', 60, { aeronaveId: 'av-902' }),
      vuelo('2026-05-03', 'ana', 60, { aeronaveId: 'av-900' }),
    ]
    expect(tiempoDeLaFlota(empatados, 'mes', '2026-05-20').filas.map((f) => f.aeronaveId)).toEqual([
      'av-900',
      'av-902',
    ])
  })

  it('piloto por aeronave: cuenta al copiloto, omite a quien no voló y ordena por nombre', () => {
    const filas = pilotosPorAeronave(
      tripulantes,
      vuelos,
      [importada('caro', '2026-02-10', 30)],
      'mes',
      '2026-05-20',
    )
    expect(filas).toEqual([
      {
        tripulanteId: 'ana',
        nombre: 'Ana',
        porAeronave: { 'av-900': 60 },
        importadoMin: 0,
        totalMin: 60,
      },
      {
        tripulanteId: 'beto',
        nombre: 'Beto',
        porAeronave: { 'av-900': 60, 'av-901': 100 },
        importadoMin: 0,
        totalMin: 160,
      },
    ])
  })

  it('las horas importadas van en su propia columna', () => {
    const [caro] = pilotosPorAeronave(
      [{ id: 'caro', nombre: 'Caro' }],
      [],
      [importada('caro', '2026-05-10', 30)],
      'mes',
      '2026-05-20',
    )
    expect(caro).toMatchObject({ porAeronave: {}, importadoMin: 30, totalMin: 30 })
  })
})

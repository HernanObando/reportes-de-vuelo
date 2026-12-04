import {
  avisosDeProgramacion,
  horasPreviasSinVuelo,
  limitesAlcanzadosConVuelo,
  limitesCercanosConVuelo,
  type HorasPrevias,
} from './avisosVuelo'

describe('avisosDeProgramacion', () => {
  it('avisa LIBRE y VACACIONES de los tripulantes del vuelo, en el orden del vuelo', () => {
    const dias = [
      { tripulanteId: 'copi', estado: 'vacaciones' },
      { tripulanteId: 'pilo', estado: 'libre' },
    ]
    expect(avisosDeProgramacion(dias, ['pilo', 'copi'])).toEqual([
      { tripulanteId: 'pilo', estado: 'libre' },
      { tripulanteId: 'copi', estado: 'vacaciones' },
    ])
  })

  it('no avisa otros estados ni a personas que no son del vuelo', () => {
    const dias = [
      { tripulanteId: 'pilo', estado: 'reserva' },
      { tripulanteId: 'pilo', estado: 'vuelo' },
      { tripulanteId: 'otro', estado: 'libre' },
    ]
    expect(avisosDeProgramacion(dias, ['pilo', 'copi'])).toEqual([])
  })

  it('sin datos no avisa', () => {
    expect(avisosDeProgramacion([], ['pilo'])).toEqual([])
  })
})

const previa = (
  tripulanteId: string,
  fecha: string,
  minutos: number,
  origen: HorasPrevias['origen'] = 'vuelo',
): HorasPrevias => ({ tripulanteId, fecha, minutos, origen })

describe('limitesAlcanzadosConVuelo', () => {
  const base = { fecha: '2026-12-04', tiempoTotalMin: 60, tripulantes: ['pilo', 'copi'] }

  it('sin horas previas y un vuelo corto, no hay límites alcanzados', () => {
    expect(limitesAlcanzadosConVuelo({ ...base, horasPrevias: [] })).toEqual([])
  })

  it('el día: 8 h previas + 1 h nueva = 9 h (límite del día) → avisa solo al que las tiene', () => {
    const r = limitesAlcanzadosConVuelo({
      ...base,
      horasPrevias: [previa('pilo', '2026-12-04', 480)],
    })
    expect(r).toHaveLength(1)
    expect(r[0].tripulanteId).toBe('pilo')
    expect(r[0].evaluacion).toMatchObject({ periodo: 'dia', usadoMin: 540, limiteMin: 540 })
  })

  it('por debajo del límite por un minuto no avisa', () => {
    const r = limitesAlcanzadosConVuelo({
      ...base,
      tiempoTotalMin: 59,
      horasPrevias: [previa('pilo', '2026-12-04', 480)],
    })
    expect(r).toEqual([])
  })

  it('un vuelo largo supera el día para los dos tripulantes', () => {
    const r = limitesAlcanzadosConVuelo({ ...base, tiempoTotalMin: 600, horasPrevias: [] })
    expect(r.map((x) => [x.tripulanteId, x.evaluacion.periodo])).toEqual([
      ['pilo', 'dia'],
      ['copi', 'dia'],
    ])
  })

  it('quincena: suma los días de la misma quincena (1–15)', () => {
    const r = limitesAlcanzadosConVuelo({
      fecha: '2026-12-10',
      tiempoTotalMin: 300,
      tripulantes: ['pilo'],
      horasPrevias: [
        previa('pilo', '2026-12-01', 480),
        previa('pilo', '2026-12-02', 480),
        previa('pilo', '2026-12-03', 480),
        previa('pilo', '2026-12-05', 480),
        previa('pilo', '2026-12-06', 480),
        previa('pilo', '2026-12-08', 300),
      ],
    })
    expect(r.map((x) => x.evaluacion.periodo)).toContain('quincena')
  })

  it('las horas de otro tripulante no cuentan', () => {
    const r = limitesAlcanzadosConVuelo({
      ...base,
      horasPrevias: [previa('otro', '2026-12-04', 540)],
    })
    expect(r).toEqual([])
  })

  it('las horas importadas cuentan solo en meses sin vuelos', () => {
    const importada = previa('pilo', '2026-12-04', 540, 'importada')
    // Mes con otro vuelo previo: la importada se ignora (regla del prototipo).
    expect(
      limitesAlcanzadosConVuelo({
        ...base,
        horasPrevias: [importada, previa('pilo', '2026-12-01', 30)],
      }),
    ).toEqual([])
    // El vuelo nuevo también cuenta como vuelo del mes: la importada de ese mes se ignora.
    expect(limitesAlcanzadosConVuelo({ ...base, horasPrevias: [importada] })).toEqual([])
    // Importada de otro mes (mismo trimestre/año) sí cuenta.
    const r = limitesAlcanzadosConVuelo({
      fecha: '2026-12-04',
      tiempoTotalMin: 60,
      tripulantes: ['pilo'],
      horasPrevias: [previa('pilo', '2026-11-20', 16200, 'importada')],
    })
    expect(r.map((x) => x.evaluacion.periodo)).toEqual(['trimestre'])
  })
})

describe('limitesCercanosConVuelo (nota ámbar: desde el 50 %, sin llegar al 100 %)', () => {
  const base = { fecha: '2026-12-04', tiempoTotalMin: 60, tripulantes: ['pilo', 'copi'] }

  it('el día: 4 h previas + 1 h = 5 h (55 % de 9 h) → ámbar solo para quien las tiene', () => {
    const r = limitesCercanosConVuelo({
      ...base,
      horasPrevias: [previa('pilo', '2026-12-04', 240)],
    })
    expect(r.filter((x) => x.evaluacion.periodo === 'dia')).toEqual([
      expect.objectContaining({ tripulanteId: 'pilo' }),
    ])
  })

  it('sin horas previas y un vuelo corto no hay nota; al 100 % ya no es ámbar sino rojo', () => {
    expect(limitesCercanosConVuelo({ ...base, horasPrevias: [] })).toEqual([])
    const rojo = { ...base, horasPrevias: [previa('pilo', '2026-12-04', 480)] }
    expect(limitesCercanosConVuelo(rojo).some((x) => x.evaluacion.periodo === 'dia')).toBe(false)
    expect(limitesAlcanzadosConVuelo(rojo)).toHaveLength(1)
  })
})

describe('horasPreviasSinVuelo', () => {
  const original = { fecha: '2026-12-04', tiempoTotalMin: 90, tripulantes: ['pilo'] }

  it('resta el vuelo original solo del día y tripulante que corresponde', () => {
    const horas = [
      previa('pilo', '2026-12-04', 120),
      previa('pilo', '2026-12-03', 120),
      previa('copi', '2026-12-04', 120),
      previa('pilo', '2026-12-04', 120, 'importada'),
    ]
    expect(horasPreviasSinVuelo(horas, original).map((h) => h.minutos)).toEqual([30, 120, 120, 120])
  })

  it('nunca deja menos de 0', () => {
    expect(horasPreviasSinVuelo([previa('pilo', '2026-12-04', 60)], original)[0].minutos).toBe(0)
  })
})

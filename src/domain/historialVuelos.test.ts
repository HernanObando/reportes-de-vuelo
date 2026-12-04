import {
  FILTRO_VUELOS_VACIO,
  filtrarVuelos,
  mesesConVuelos,
  totalesDeVuelos,
  type VueloFiltrable,
} from './historialVuelos'

const v = (c: Partial<VueloFiltrable> & { fecha: string }): VueloFiltrable => ({
  aeronaveId: 'av1',
  pilotoId: 'p1',
  copilotoId: null,
  tipoVuelo: 'ferry',
  tiempoTotalMin: 90,
  tiempoVueloMin: 80,
  ...c,
})

const vuelos = [
  v({ fecha: '2026-11-30' }),
  v({ fecha: '2026-12-02', aeronaveId: 'av2', copilotoId: 'c1', tipoVuelo: 'survey' }),
  v({ fecha: '2026-12-10', pilotoId: 'p2', tiempoTotalMin: 60, tiempoVueloMin: 50 }),
]

describe('filtrarVuelos', () => {
  it('sin criterios devuelve todo, por fecha descendente', () => {
    expect(filtrarVuelos(vuelos, FILTRO_VUELOS_VACIO).map((x) => x.fecha)).toEqual([
      '2026-12-10',
      '2026-12-02',
      '2026-11-30',
    ])
  })

  it('por mes (el 30/11 no entra en diciembre)', () => {
    expect(filtrarVuelos(vuelos, { ...FILTRO_VUELOS_VACIO, mes: '2026-12' })).toHaveLength(2)
  })

  it('por aeronave y por tipo de vuelo', () => {
    expect(filtrarVuelos(vuelos, { ...FILTRO_VUELOS_VACIO, aeronaveId: 'av2' })).toHaveLength(1)
    expect(filtrarVuelos(vuelos, { ...FILTRO_VUELOS_VACIO, tipoVuelo: 'ferry' })).toHaveLength(2)
  })

  it('por tripulante: como piloto o como copiloto', () => {
    expect(filtrarVuelos(vuelos, { ...FILTRO_VUELOS_VACIO, tripulanteId: 'c1' })).toHaveLength(1)
    expect(filtrarVuelos(vuelos, { ...FILTRO_VUELOS_VACIO, tripulanteId: 'p1' })).toHaveLength(2)
  })

  it('criterios combinados y sin resultados', () => {
    const f = { ...FILTRO_VUELOS_VACIO, mes: '2026-12', aeronaveId: 'av1', tripulanteId: 'p1' }
    expect(filtrarVuelos(vuelos, f)).toEqual([])
  })

  it('a igual fecha conserva el orden de la lista', () => {
    const iguales = [
      v({ fecha: '2026-12-02', pilotoId: 'a' }),
      v({ fecha: '2026-12-02', pilotoId: 'b' }),
    ]
    expect(filtrarVuelos(iguales, FILTRO_VUELOS_VACIO).map((x) => x.pilotoId)).toEqual(['a', 'b'])
  })

  it('no modifica la lista original', () => {
    const copia = [...vuelos]
    filtrarVuelos(vuelos, FILTRO_VUELOS_VACIO)
    expect(vuelos).toEqual(copia)
  })
})

describe('totalesDeVuelos', () => {
  it('suma vuelos, tiempo total y tiempo de vuelo', () => {
    expect(totalesDeVuelos(vuelos)).toEqual({ vuelos: 3, tiempoTotalMin: 240, tiempoVueloMin: 210 })
  })

  it('lista vacía: ceros', () => {
    expect(totalesDeVuelos([])).toEqual({ vuelos: 0, tiempoTotalMin: 0, tiempoVueloMin: 0 })
  })
})

describe('mesesConVuelos', () => {
  it('meses distintos, del más reciente al más antiguo', () => {
    expect(mesesConVuelos(vuelos)).toEqual(['2026-12', '2026-11'])
  })
})

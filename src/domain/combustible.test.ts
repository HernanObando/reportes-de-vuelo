import {
  aLibras,
  calcularCombustible,
  combustibleDesdePrototipo,
  DENSIDAD_LB_POR_GAL,
  leerNumeroCombustible,
  librasAGalones,
  tanqueadoDelMes,
  validarCombustible,
  type EntradaCombustible,
} from './combustible'

const lb = (valor: number) => ({ valor, unidad: 'lb' as const })
const gal = (valor: number) => ({ valor, unidad: 'gal' as const })

describe('densidades y conversión', () => {
  it('Jet A1 6.7 lb/gal y AVGAS 6 lb/gal', () => {
    expect(DENSIDAD_LB_POR_GAL).toEqual({ jet_a1: 6.7, avgas: 6 })
  })
  it('galones → libras y libras → galones', () => {
    expect(aLibras(gal(100), 'jet_a1')).toBeCloseTo(670)
    expect(aLibras(gal(100), 'avgas')).toBe(600)
    expect(aLibras(lb(500), 'avgas')).toBe(500)
    expect(librasAGalones(670, 'jet_a1')).toBeCloseTo(100)
  })
})

describe('calcularCombustible (cbCalc)', () => {
  it('consumido = total − remanente, en lb y gal, con unidades mezcladas', () => {
    const c = calcularCombustible({
      tipo: 'avgas',
      tanqueado: gal(50),
      total: lb(900),
      remanente: gal(100),
    })
    expect(c).toEqual({
      tanqueadoLb: 300,
      totalLb: 900,
      remanenteLb: 600,
      consumidoLb: 300,
      tanqueadoGal: 50,
      totalGal: 150,
      remanenteGal: 100,
      consumidoGal: 50,
      antesDeTanquearLb: 600,
    })
  })
  it('sin tanqueado: tanqueado y antes de tanquear quedan en null', () => {
    const c = calcularCombustible({
      tipo: 'jet_a1',
      tanqueado: null,
      total: lb(1000),
      remanente: lb(400),
    })
    expect(c).toMatchObject({
      tanqueadoLb: null,
      tanqueadoGal: null,
      antesDeTanquearLb: null,
      consumidoLb: 600,
    })
  })
  it('null si falta el tipo, el total o el remanente', () => {
    expect(
      calcularCombustible({ tipo: null, tanqueado: null, total: lb(1), remanente: lb(1) }),
    ).toBeNull()
    expect(
      calcularCombustible({ tipo: 'avgas', tanqueado: null, total: null, remanente: lb(1) }),
    ).toBeNull()
    expect(
      calcularCombustible({ tipo: 'avgas', tanqueado: null, total: lb(1), remanente: null }),
    ).toBeNull()
  })
})

describe('leerNumeroCombustible (num)', () => {
  it.each([
    ['', null],
    ['   ', null],
    ['0', 0],
    ['12', 12],
    [' 12,5 ', 12.5],
    ['12.5', 12.5],
    ['-1', 'invalido'],
    ['abc', 'invalido'],
    ['1e3', 1000],
  ])('%j → %j', (texto, esperado) => expect(leerNumeroCombustible(texto)).toBe(esperado))
  it('null o undefined = vacío', () => {
    expect(leerNumeroCombustible(null)).toBeNull()
    expect(leerNumeroCombustible(undefined)).toBeNull()
  })
})

describe('validarCombustible (cbRead)', () => {
  const entrada = (
    tipo: EntradaCombustible['tipo'],
    t: string,
    a: string,
    r: string,
    unidades: ['lb' | 'gal', 'lb' | 'gal', 'lb' | 'gal'] = ['lb', 'lb', 'lb'],
  ): EntradaCombustible => ({
    tipo,
    tanqueado: { texto: t, unidad: unidades[0] },
    total: { texto: a, unidad: unidades[1] },
    remanente: { texto: r, unidad: unidades[2] },
  })

  it('todo vacío y sin tipo: válido, sin datos', () => {
    expect(validarCombustible(entrada(null, '', '', ''))).toEqual({ ok: true, datos: null })
  })
  it('valores sin tipo → tipo_requerido', () => {
    expect(validarCombustible(entrada(null, '', '100', '50'))).toEqual({
      ok: false,
      error: 'tipo_requerido',
    })
  })
  it('tipo sin total o remanente, o con valores inválidos → total_y_remanente_requeridos', () => {
    for (const e of [
      entrada('avgas', '', '', ''),
      entrada('avgas', '10', '100', ''),
      entrada('avgas', '', '-5', '10'),
      entrada('avgas', 'x', '100', '50'),
    ]) {
      expect(validarCombustible(e)).toEqual({ ok: false, error: 'total_y_remanente_requeridos' })
    }
  })
  it('remanente mayor que el total → remanente_supera_total (con unidades distintas)', () => {
    // 100 gal de Jet A1 = 670 lb > 600 lb de total.
    expect(validarCombustible(entrada('jet_a1', '', '600', '100', ['lb', 'lb', 'gal']))).toEqual({
      ok: false,
      error: 'remanente_supera_total',
    })
  })
  it('tanqueado mayor que el total → tanqueado_supera_total', () => {
    expect(validarCombustible(entrada('avgas', '601', '600', '100'))).toEqual({
      ok: false,
      error: 'tanqueado_supera_total',
    })
  })
  it('remanente igual al total es válido y devuelve los datos', () => {
    expect(validarCombustible(entrada('avgas', '', '100', '100', ['lb', 'gal', 'gal']))).toEqual({
      ok: true,
      datos: { tipo: 'avgas', tanqueado: null, total: gal(100), remanente: gal(100) },
    })
  })
})

describe('combustibleDesdePrototipo (cbNorm)', () => {
  it('formato nuevo {tipo, t, a, r}', () => {
    expect(
      combustibleDesdePrototipo({
        tipo: 'Jet A1',
        t: { v: 10, u: 'gal' },
        a: { v: 900, u: 'lb' },
        r: { v: 100, u: 'lb' },
      }),
    ).toEqual({ tipo: 'jet_a1', tanqueado: gal(10), total: lb(900), remanente: lb(100) })
  })
  it('formato antiguo {tipo, t, r, u}: t es el total, sin tanqueado', () => {
    expect(combustibleDesdePrototipo({ tipo: 'AVGAS', t: 80, r: 20, u: 'gal' })).toEqual({
      tipo: 'avgas',
      tanqueado: null,
      total: gal(80),
      remanente: gal(20),
    })
    expect(combustibleDesdePrototipo({ tipo: 'AVGAS', t: 80, r: 20 })).toMatchObject({
      total: lb(80),
    })
  })
  it('sin datos, sin tipo o tipo desconocido', () => {
    expect(combustibleDesdePrototipo(null)).toBeNull()
    expect(
      combustibleDesdePrototipo({ t: null, a: { v: 1, u: 'lb' }, r: { v: 1, u: 'lb' } }),
    ).toMatchObject({ tipo: null })
    expect(combustibleDesdePrototipo({ tipo: 'Diesel', a: null, r: null })).toMatchObject({
      tipo: null,
      total: null,
    })
  })
})

describe('tanqueadoDelMes (fuelMes)', () => {
  const aeronaves = [
    { id: 'a2', matricula: 'HK-5002', modelo: 'C208' },
    { id: 'a1', matricula: 'HK-5001', modelo: null },
  ]
  const vuelo = (
    aeronaveId: string,
    fecha: string,
    combustible: Parameters<typeof calcularCombustible>[0] | null,
  ) => ({
    aeronaveId,
    fecha,
    combustible,
  })

  it('suma lb y gal por aeronave, ordena por matrícula e incluye aeronaves sin tanqueo', () => {
    const r = tanqueadoDelMes(
      aeronaves,
      [
        vuelo('a1', '2026-03-02', {
          tipo: 'avgas',
          tanqueado: gal(10),
          total: lb(1),
          remanente: lb(1),
        }),
        vuelo('a1', '2026-03-20', {
          tipo: 'avgas',
          tanqueado: lb(120),
          total: lb(1),
          remanente: lb(1),
        }),
        vuelo('a1', '2026-04-01', {
          tipo: 'avgas',
          tanqueado: lb(999),
          total: lb(1),
          remanente: lb(1),
        }), // otro mes
        vuelo('a1', '2026-03-21', {
          tipo: 'avgas',
          tanqueado: lb(0),
          total: lb(1),
          remanente: lb(1),
        }), // 0: no cuenta
        vuelo('a1', '2026-03-22', null),
      ],
      '2026-03',
    )
    expect(r.filas.map((f) => f.matricula)).toEqual(['HK-5001', 'HK-5002'])
    expect(r.filas[0]).toEqual({
      aeronaveId: 'a1',
      matricula: 'HK-5001',
      modelo: '',
      vuelos: 2,
      libras: 180,
      galones: 30,
    })
    expect(r.filas[1]).toMatchObject({ vuelos: 0, libras: 0, galones: 0, modelo: 'C208' })
    expect(r.total).toEqual({ vuelos: 2, libras: 180, galones: 30 })
    expect(r.vuelosEnGalonesSinTipo).toBe(0)
  })

  it('galones sin tipo: no se suman y se cuentan aparte; libras sin tipo: solo suman libras', () => {
    const r = tanqueadoDelMes(
      aeronaves,
      [
        vuelo('a2', '2026-03-05', { tipo: null, tanqueado: gal(40), total: null, remanente: null }),
        vuelo('a2', '2026-03-06', { tipo: null, tanqueado: lb(100), total: null, remanente: null }),
      ],
      '2026-03',
    )
    expect(r.vuelosEnGalonesSinTipo).toBe(1)
    expect(r.filas[1]).toMatchObject({ vuelos: 1, libras: 100, galones: 0 })
  })

  it('un vuelo de una aeronave que no está en la lista crea su fila', () => {
    const r = tanqueadoDelMes(
      [],
      [
        vuelo('x', '2026-03-01', {
          tipo: 'jet_a1',
          tanqueado: lb(67),
          total: null,
          remanente: null,
        }),
      ],
      '2026-03',
    )
    expect(r.filas).toEqual([
      {
        aeronaveId: 'x',
        matricula: 'x',
        modelo: '',
        vuelos: 1,
        libras: 67,
        galones: expect.closeTo(10, 9),
      },
    ])
  })
})

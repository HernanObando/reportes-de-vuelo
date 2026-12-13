import { validarVuelo, VALORES_VUELO_VACIOS, type ValoresVuelo } from './esquemaVuelo'

const contexto = { aeronaves: ['av-1'] }

const valido: ValoresVuelo = {
  ...VALORES_VUELO_VACIOS,
  fecha: '2026-12-04',
  aeronaveId: 'av-1',
  tipoVuelo: 'ferry',
  origen: 'SKAR',
  destino: 'SKBO',
  pilotoId: 't-1',
  horaEncendido: '23:30',
  horaApagado: '01:00',
  horaDespegue: '23:35',
  horaAterrizaje: '00:55',
  referenciaHoraria: 'COL',
}

function errores(cambios: Partial<ValoresVuelo>) {
  const r = validarVuelo({ ...valido, ...cambios }, contexto)
  return r.ok ? {} : r.errores
}

describe('validarVuelo', () => {
  it('un vuelo válido que cruza la medianoche calcula los tiempos en minutos', () => {
    const r = validarVuelo(valido, contexto)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.datos.tiempoTotalMin).toBe(90)
      expect(r.datos.tiempoVueloMin).toBe(80)
      expect(r.datos.tiempoVisualMin).toBeNull()
      expect(r.datos.copilotoId).toBeNull()
      expect(r.datos.combustible).toBeNull()
    }
  })

  it('la referencia horaria es obligatoria (COL o UTC) y se guarda la escogida', () => {
    expect(errores({ referenciaHoraria: '' })).toEqual({
      referenciaHoraria: 'Escoge si las horas son locales (COL) o UTC',
    })
    expect(errores({ referenciaHoraria: 'GMT' }).referenciaHoraria).toBe(
      'Escoge si las horas son locales (COL) o UTC',
    )
    const r = validarVuelo({ ...valido, referenciaHoraria: 'UTC' }, contexto)
    expect(r.ok && r.datos.referenciaHoraria).toBe('UTC')
  })

  it('sin hora de encendido o de apagado no guarda (son obligatorias)', () => {
    expect(errores({ horaEncendido: '' }).horaEncendido).toBeTruthy()
    expect(errores({ horaApagado: '' }).horaApagado).toBeTruthy()
  })

  it('campos obligatorios vacíos', () => {
    const r = validarVuelo(VALORES_VUELO_VACIOS, contexto)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(Object.keys(r.errores)).toEqual(
        expect.arrayContaining([
          'fecha',
          'aeronaveId',
          'tipoVuelo',
          'origen',
          'destino',
          'pilotoId',
          'horaEncendido',
          'horaApagado',
          'horaDespegue',
          'horaAterrizaje',
          'referenciaHoraria',
        ]),
      )
    }
  })

  it('aeronave que no está activa', () => {
    expect(errores({ aeronaveId: 'otra' }).aeronaveId).toMatch(/no está activa/)
  })

  it('origen y destino: cualquier código OACI de 4 letras, pasado a mayúsculas', () => {
    const r = validarVuelo({ ...valido, origen: ' skcl ', destino: 'zzzz' }, contexto)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.datos).toMatchObject({ origen: 'SKCL', destino: 'ZZZZ' })
  })

  it('origen y destino: vacío o con formato inválido', () => {
    expect(errores({ origen: '' }).origen).toMatch(/Escribe el código OACI de origen/)
    expect(errores({ destino: '  ' }).destino).toMatch(/Escribe el código OACI de destino/)
    for (const malo of ['SKA', 'SKARX', 'SK4R', 'SK R', 'ÁBCD']) {
      expect(errores({ origen: malo }).origen).toMatch(/4 letras de la A a la Z/)
      expect(errores({ destino: malo }).destino).toMatch(/4 letras de la A a la Z/)
    }
  })

  it('tipo "Otro" pide el texto', () => {
    expect(errores({ tipoVuelo: 'otro' }).tipoVueloOtro).toMatch(/cuál es el tipo/)
    expect(errores({ tipoVuelo: 'otro', tipoVueloOtro: 'Fotografía' })).toEqual({})
  })

  it('copiloto distinto del piloto', () => {
    expect(errores({ copilotoId: 't-1' }).copilotoId).toMatch(/distinto del piloto/)
    expect(errores({ copilotoId: 't-2' })).toEqual({})
  })

  it('horas inválidas, una por campo', () => {
    const e = errores({ horaEncendido: '25:00', horaApagado: '12:75' })
    expect(e.horaEncendido).toBe('La hora va de 00 a 23')
    expect(e.horaApagado).toBe('Los minutos van de 00 a 59')
    expect(e.horaDespegue).toBeUndefined()
  })

  it('el tiempo de vuelo no puede superar el total', () => {
    const e = errores({ horaDespegue: '22:00', horaAterrizaje: '01:00' })
    expect(e.horaAterrizaje).toMatch(/no puede superar el tiempo total \(01:30\)/)
  })

  it('H-04: visual e instrumentos solo con números se guardan en minutos', () => {
    const r = validarVuelo({ ...valido, tiempoVisual: '0100', tiempoInstrumentos: '30' }, contexto)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.datos).toMatchObject({ tiempoVisualMin: 60, tiempoInstrumentosMin: 30 })
    expect(errores({ tiempoVisual: '075' }).tiempoVisual).toBe('Los minutos van de 00 a 59')
  })

  it('visual e instrumentos: formato y suma', () => {
    expect(errores({ tiempoVisual: 'abc' }).tiempoVisual).toMatch(/HH:MM/)
    expect(errores({ tiempoInstrumentos: '9:99' }).tiempoInstrumentos).toBe(
      'Los minutos van de 00 a 59',
    )
    expect(
      errores({ tiempoVisual: '01:00', tiempoInstrumentos: '00:45' }).tiempoInstrumentos,
    ).toMatch(/\(01:45\).*\(01:30\)/)
    const r = validarVuelo(
      { ...valido, tiempoVisual: '01:00', tiempoInstrumentos: '00:30' },
      contexto,
    )
    expect(r.ok && [r.datos.tiempoVisualMin, r.datos.tiempoInstrumentosMin]).toEqual([60, 30])
  })

  it('combustible: cada error de src/domain en su campo', () => {
    expect(errores({ total: '100' }).combustibleTipo).toMatch(/tipo de combustible/)
    expect(errores({ combustibleTipo: 'avgas', total: '100' }).total).toMatch(/remanente/)
    expect(errores({ combustibleTipo: 'avgas', total: '100', remanente: '120' }).remanente).toMatch(
      /remanente no puede superar/,
    )
    expect(
      errores({ combustibleTipo: 'avgas', total: '100', remanente: '10', tanqueado: '150' })
        .tanqueado,
    ).toMatch(/tanqueado no puede superar/)
  })

  it('combustible válido en galones', () => {
    const r = validarVuelo(
      {
        ...valido,
        combustibleTipo: 'jet_a1',
        total: '50',
        totalUnidad: 'gal',
        remanente: '20',
        remanenteUnidad: 'gal',
      },
      contexto,
    )
    expect(r.ok && r.datos.combustible?.total).toEqual({ valor: 50, unidad: 'gal' })
  })

  it('observaciones: máximo 2000 caracteres', () => {
    expect(errores({ observaciones: 'x'.repeat(2001) }).observaciones).toMatch(/2000/)
  })

  it('origen y destino se guardan en mayúsculas y el texto vacío queda null', () => {
    const r = validarVuelo(
      { ...valido, origen: ' skar ', numeroHoja: '  ', observaciones: ' ' },
      contexto,
    )
    expect(r.ok && [r.datos.origen, r.datos.numeroHoja, r.datos.observaciones]).toEqual([
      'SKAR',
      null,
      null,
    ])
  })
})

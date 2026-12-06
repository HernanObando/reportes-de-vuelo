import {
  calcularTiemposVuelo,
  diferenciaMinutos,
  fechaEnBogota,
  formatearDuracion,
  formatearHora,
  parsearHora,
  relojDeVuelo,
} from './tiempos'

describe('parsearHora', () => {
  it.each([
    ['00:00', 0],
    ['09:05', 545],
    ['12:00', 720],
    ['23:59', 1439],
  ])('"%s" = %i minutos', (texto, esperado) => {
    expect(parsearHora(texto)).toBe(esperado)
  })

  it.each([
    '24:00',
    '9:30',
    '12:60',
    '12:5',
    '1200',
    '12-00',
    ' 12:00',
    '12:00 ',
    'aa:bb',
    '',
    null,
    undefined,
  ])('rechaza %j', (texto) => {
    expect(parsearHora(texto)).toBeNull()
  })
})

describe('diferenciaMinutos', () => {
  it('mismo día', () => expect(diferenciaMinutos('08:00', '10:30')).toBe(150))
  it('cruza la medianoche: 23:30 → 01:00 = 90', () =>
    expect(diferenciaMinutos('23:30', '01:00')).toBe(90))
  it('hasta medianoche exacta: 23:00 → 00:00 = 60', () =>
    expect(diferenciaMinutos('23:00', '00:00')).toBe(60))
  it('horas iguales = 0', () => expect(diferenciaMinutos('10:00', '10:00')).toBe(0))
  it('un minuto antes cruza casi un día: 10:00 → 09:59 = 1439', () =>
    expect(diferenciaMinutos('10:00', '09:59')).toBe(1439))
  it('hora inválida = null', () => {
    expect(diferenciaMinutos('8:00', '10:00')).toBeNull()
    expect(diferenciaMinutos('08:00', '24:00')).toBeNull()
  })
})

describe('formatearDuracion (H:MM sin límite de 24 h)', () => {
  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [59, '0:59'],
    [60, '1:00'],
    [1439, '23:59'],
    [1440, '24:00'],
    [75030, '1250:30'],
  ])('%i → "%s"', (minutos, esperado) => {
    expect(formatearDuracion(minutos)).toBe(esperado)
  })

  it('rechaza negativos y no enteros', () => {
    expect(() => formatearDuracion(-1)).toThrow(RangeError)
    expect(() => formatearDuracion(1.5)).toThrow(RangeError)
  })
})

describe('formatearHora (HH:MM)', () => {
  it.each([
    [0, '00:00'],
    [90, '01:30'],
    [545, '09:05'],
    [1439, '23:59'],
  ])('%i → "%s"', (minutos, esperado) => {
    expect(formatearHora(minutos)).toBe(esperado)
  })

  it('rechaza negativos', () => expect(() => formatearHora(-5)).toThrow(RangeError))
})

describe('fechaEnBogota (UTC−5)', () => {
  it('antes de las 5:00 UTC todavía es el día anterior en Colombia', () => {
    expect(fechaEnBogota(new Date('2026-01-01T04:59:00Z'))).toBe('2025-12-31')
  })
  it('desde las 5:00 UTC ya es el día siguiente', () => {
    expect(fechaEnBogota(new Date('2026-01-01T05:00:00Z'))).toBe('2026-01-01')
  })
})

describe('calcularTiemposVuelo', () => {
  const base = { encendido: '08:00', apagado: '10:00', despegue: '08:10', aterrizaje: '09:50' }

  it('calcula tiempo total y de vuelo; visual e instrumentos vacíos = 0', () => {
    expect(calcularTiemposVuelo(base)).toEqual({
      ok: true,
      tiempoTotalMin: 120,
      tiempoVueloMin: 100,
      tiempoVisualMin: 0,
      tiempoInstrumentosMin: 0,
    })
  })

  it('vuelo que cruza la medianoche', () => {
    const r = calcularTiemposVuelo({
      encendido: '23:30',
      apagado: '01:00',
      despegue: '23:40',
      aterrizaje: '00:50',
    })
    expect(r).toMatchObject({ ok: true, tiempoTotalMin: 90, tiempoVueloMin: 70 })
  })

  it('visual e instrumentos válidos (con espacios alrededor, como readCond)', () => {
    const r = calcularTiemposVuelo({ ...base, visual: ' 01:00 ', instrumentos: '00:30' })
    expect(r).toMatchObject({ ok: true, tiempoVisualMin: 60, tiempoInstrumentosMin: 30 })
  })

  it('visual + instrumentos igual al total es válido', () => {
    const r = calcularTiemposVuelo({ ...base, visual: '01:30', instrumentos: '00:30' })
    expect(r.ok).toBe(true)
  })

  // Casos escritos a mano: guardar / guardaEdit / readCond leen el DOM y no se pueden aislar.
  it('hora con formato inválido → hora_invalida (guardar: "Ingrese todas las horas…")', () => {
    expect(calcularTiemposVuelo({ ...base, apagado: '10:0' })).toEqual({
      ok: false,
      error: 'hora_invalida',
    })
  })

  it('vuelo mayor que el total → vuelo_supera_total', () => {
    expect(calcularTiemposVuelo({ ...base, despegue: '07:50', aterrizaje: '10:10' })).toEqual({
      ok: false,
      error: 'vuelo_supera_total',
      tiempoTotalMin: 120,
    })
  })

  it('visual con formato inválido → condicion_invalida', () => {
    expect(calcularTiemposVuelo({ ...base, visual: '1:00' })).toEqual({
      ok: false,
      error: 'condicion_invalida',
    })
  })

  it('visual + instrumentos mayor que el total → condiciones_superan_total', () => {
    expect(calcularTiemposVuelo({ ...base, visual: '01:30', instrumentos: '00:31' })).toEqual({
      ok: false,
      error: 'condiciones_superan_total',
      tiempoTotalMin: 120,
      sumaCondicionesMin: 121,
    })
  })

  it('respeta el orden de validación del prototipo: hora inválida antes que lo demás', () => {
    const r = calcularTiemposVuelo({ ...base, encendido: 'x', visual: 'y' })
    expect(r).toEqual({ ok: false, error: 'hora_invalida' })
  })
})

describe('relojDeVuelo', () => {
  it('hora de Colombia (UTC−5) y hora UTC en 24 h', () => {
    expect(relojDeVuelo(new Date('2026-12-06T19:35:20Z'))).toEqual({
      fechaLocal: '06/12/2026',
      horaLocal: '14:35',
      fechaUtc: '06/12/2026',
      horaUtc: '19:35',
    })
  })

  it('la medianoche es 00:00 (no 24:00) y la fecha puede diferir entre Colombia y UTC', () => {
    expect(relojDeVuelo(new Date('2026-12-07T05:00:00Z'))).toEqual({
      fechaLocal: '07/12/2026',
      horaLocal: '00:00',
      fechaUtc: '07/12/2026',
      horaUtc: '05:00',
    })
    expect(relojDeVuelo(new Date('2026-12-31T23:59:59Z'))).toEqual({
      fechaLocal: '31/12/2026',
      horaLocal: '18:59',
      fechaUtc: '31/12/2026',
      horaUtc: '23:59',
    })
    expect(relojDeVuelo(new Date('2027-01-01T02:30:00Z'))).toEqual({
      fechaLocal: '31/12/2026',
      horaLocal: '21:30',
      fechaUtc: '01/01/2027',
      horaUtc: '02:30',
    })
  })
})

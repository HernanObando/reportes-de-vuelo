import {
  calcularTiemposVuelo,
  diferenciaMinutos,
  completarParte,
  completarTiempo,
  ERROR_DE_FORMATO_DE_TIEMPO,
  ERROR_DE_HORA,
  ERROR_DE_MINUTOS,
  errorDeTiempo,
  fechaEnBogota,
  formatearDuracion,
  formatearTiempoEscrito,
  partesDeTiempo,
  repartirTiempo,
  tiempoEnPalabras,
  unirTiempo,
  formatearHora,
  horaDeLaBase,
  minutosDeDuracion,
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

describe('horaDeLaBase (H-01: horas de la base para el formulario)', () => {
  it.each([
    ['08:00:00', '08:00'],
    ['23:59:59', '23:59'],
    ['00:05:00.000000', '00:05'],
    [' 10:30:00 ', '10:30'],
  ])('%s → %s', (texto, esperado) => {
    expect(horaDeLaBase(texto)).toBe(esperado)
    expect(parsearHora(horaDeLaBase(texto))).not.toBeNull()
  })

  it('deja igual una hora que ya viene como HH:MM', () => {
    expect(horaDeLaBase('09:25')).toBe('09:25')
  })

  it('null, undefined o vacío → ""', () => {
    expect(horaDeLaBase(null)).toBe('')
    expect(horaDeLaBase(undefined)).toBe('')
    expect(horaDeLaBase('')).toBe('')
  })

  it('no disfraza una hora inválida: queda igual para que el formulario la rechace', () => {
    expect(horaDeLaBase('24:00:00')).toBe('24:00:00')
    expect(horaDeLaBase('8:00:00')).toBe('8:00:00')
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

describe('formatearDuracion (HH:MM sin límite de 24 h)', () => {
  it.each([
    [0, '00:00'],
    [5, '00:05'],
    [59, '00:59'],
    [60, '01:00'],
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

describe('tiempos escritos por el usuario (H-04)', () => {
  it('los mensajes son los que pidió Darío', () => {
    expect(ERROR_DE_FORMATO_DE_TIEMPO).toBe('Escribe la hora como HH:MM, por ejemplo 10:00')
    expect(ERROR_DE_MINUTOS).toBe('Los minutos van de 00 a 59')
    expect(ERROR_DE_HORA).toBe('La hora va de 00 a 23')
  })

  it.each([
    // Los ejemplos de Darío.
    ['10:00', '10:00'],
    ['01:15', '01:15'],
    ['1:15', '01:15'],
    ['1025:25', '1025:25'],
    ['25159:16', '25159:16'],
    // Con punto, coma o solo números.
    ['10.00', '10:00'],
    ['10,00', '10:00'],
    ['1000', '10:00'],
    ['0200', '02:00'],
    ['130', '01:30'],
    ['125030', '1250:30'],
    // 1 o 2 dígitos son minutos.
    ['45', '00:45'],
    ['5', '00:05'],
    ['0', '00:00'],
    ['1250:5', '1250:05'],
    [' 7:05 ', '07:05'],
    // La parte que falta se completa con ceros.
    ['2:', '02:00'],
    ['1250:', '1250:00'],
    [':30', '00:30'],
  ])('duración %j → %s', (texto, esperado) => {
    expect(formatearTiempoEscrito(texto, 'duracion')).toBe(esperado)
    expect(formatearDuracion(minutosDeDuracion(texto)!)).toBe(esperado)
    expect(errorDeTiempo(texto, 'duracion')).toBeNull()
  })

  it.each([
    ['10:00', '10:00'],
    ['01:15', '01:15'],
    ['1:15', '01:15'],
    ['10.00', '10:00'],
    ['10,00', '10:00'],
    ['1000', '10:00'],
    ['800', '08:00'],
    ['0000', '00:00'],
    ['23:59', '23:59'],
    [' 2359 ', '23:59'],
    ['10:', '10:00'],
    ['10:5', '10:05'],
    ['1:', '01:00'],
    [':30', '00:30'],
  ])('hora del día %j → %s', (texto, esperado) => {
    expect(formatearTiempoEscrito(texto, 'hora')).toBe(esperado)
    expect(parsearHora(formatearTiempoEscrito(texto, 'hora'))).not.toBeNull()
    expect(errorDeTiempo(texto, 'hora')).toBeNull()
  })

  it.each([
    ['10:60', 'hora'],
    ['1075', 'hora'],
    ['10.99', 'hora'],
    ['1:60', 'duracion'],
    ['1250:75', 'duracion'],
    ['90', 'duracion'],
    ['0260', 'duracion'],
    ['8:75', 'hora'],
  ] as const)('%j (%s): los minutos pasan de 59', (texto, tipo) => {
    expect(errorDeTiempo(texto, tipo)).toBe(ERROR_DE_MINUTOS)
    expect(formatearTiempoEscrito(texto, tipo)).toBe(texto)
  })

  it.each(['24:00', '2400', '25:', '99:75', '25159:16'])(
    'hora del día %j: la hora pasa de 23',
    (texto) => {
      expect(errorDeTiempo(texto, 'hora')).toBe(ERROR_DE_HORA)
      expect(formatearTiempoEscrito(texto, 'hora')).toBe(texto)
    },
  )

  it.each(['8', '45', '12345', ':', '10-00', 'diez'])('hora del día %j: no es válida', (texto) => {
    expect(errorDeTiempo(texto, 'hora')).toBe(ERROR_DE_FORMATO_DE_TIEMPO)
    expect(formatearTiempoEscrito(texto, 'hora')).toBe(texto)
  })

  it.each(['abc', '-3', ':', '2.', '2.5', '12,5', '1.250', '1:00:00', '2 00', '2:000'])(
    'duración %j: formato inválido',
    (texto) => {
      expect(minutosDeDuracion(texto)).toBeNull()
      expect(errorDeTiempo(texto, 'duracion')).toBe(ERROR_DE_FORMATO_DE_TIEMPO)
      expect(formatearTiempoEscrito(texto, 'duracion')).toBe(texto)
    },
  )

  it('vacío: en una duración son 0 minutos, en una hora falta; nunca se rellena', () => {
    expect(minutosDeDuracion('')).toBe(0)
    expect(minutosDeDuracion(null)).toBe(0)
    expect(minutosDeDuracion(undefined)).toBe(0)
    expect(errorDeTiempo('  ', 'duracion')).toBeNull()
    expect(errorDeTiempo('', 'hora')).toBe(ERROR_DE_FORMATO_DE_TIEMPO)
    expect(formatearTiempoEscrito('', 'hora')).toBe('')
    expect(formatearTiempoEscrito('', 'duracion')).toBe('')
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

  it('H-04: visual e instrumentos escritos solo con números', () => {
    const r = calcularTiemposVuelo({ ...base, visual: '100', instrumentos: '45' })
    expect(r).toMatchObject({ ok: true, tiempoVisualMin: 60, tiempoInstrumentosMin: 45 })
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
    expect(calcularTiemposVuelo({ ...base, visual: '1:60' })).toEqual({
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
  it('fecha corta en español, hora de Colombia (UTC−5) y hora UTC en 24 h', () => {
    expect(relojDeVuelo(new Date('2026-12-05T17:51:20Z'))).toEqual({
      fechaCorta: 'sáb 5 dic 2026',
      fechaLarga: 'sábado 5 de diciembre de 2026',
      horaLocal: '12:51',
      horaUtc: '17:51',
      diaUtcDistinto: null,
    })
  })

  it('la medianoche es 00:00 (no 24:00)', () => {
    expect(relojDeVuelo(new Date('2026-12-07T05:00:00Z'))).toMatchObject({
      fechaCorta: 'lun 7 dic 2026',
      horaLocal: '00:00',
      horaUtc: '05:00',
    })
  })

  it('cuando en UTC ya es otro día lo indica, también al cambiar de año', () => {
    expect(relojDeVuelo(new Date('2027-01-01T02:30:00Z'))).toEqual({
      fechaCorta: 'jue 31 dic 2026',
      fechaLarga: 'jueves 31 de diciembre de 2026',
      horaLocal: '21:30',
      horaUtc: '02:30',
      diaUtcDistinto: '1 ene',
    })
  })

  it('abrevia todos los días y meses a tres letras', () => {
    const cortas = Array.from(
      { length: 12 },
      (_, mes) => relojDeVuelo(new Date(Date.UTC(2026, mes, 15, 12))).fechaCorta,
    )
    expect(cortas.map((c) => c.split(' ')[2])).toEqual([
      'ene',
      'feb',
      'mar',
      'abr',
      'may',
      'jun',
      'jul',
      'ago',
      'sep',
      'oct',
      'nov',
      'dic',
    ])
    const semana = Array.from(
      { length: 7 },
      (_, d) => relojDeVuelo(new Date(Date.UTC(2026, 11, 6 + d, 12))).fechaCorta.split(' ')[0],
    )
    expect(semana).toEqual(['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'])
  })
})

describe('las dos partes del campo [HH] : [MM]', () => {
  it.each([
    ['10:00', '10', '00'],
    ['1250:30', '1250', '30'],
    ['10.00', '10', '00'],
    ['10,00', '10', '00'],
    ['1000', '10', '00'],
    [' 800 ', '8', '00'],
    ['25159:16', '25159', '16'],
    ['10:', '10', ''],
    [':30', '', '30'],
  ])('pegar %j reparte %j y %j', (texto, horas, minutos) => {
    expect(repartirTiempo(texto)).toEqual({ horas, minutos })
  })

  it.each(['5', '45', 'abc', '10-00', '1:00:00', '10:000', '12.5', '10.', ''])(
    '%j no se reparte',
    (texto) => {
      expect(repartirTiempo(texto)).toBeNull()
    },
  )

  it('separa y vuelve a unir sin perder lo escrito a medias', () => {
    for (const texto of ['', '10:', ':30', '1:5', '1250:30']) {
      expect(unirTiempo(partesDeTiempo(texto))).toBe(texto)
    }
    expect(partesDeTiempo('1000')).toEqual({ horas: '10', minutos: '00' })
    expect(partesDeTiempo('8')).toEqual({ horas: '8', minutos: '' })
  })

  it('completa con ceros solo lo escrito', () => {
    expect(['', '1', '05', '1250'].map(completarParte)).toEqual(['', '01', '05', '1250'])
  })

  it.each([
    ['1', '5', 'hora', '01', '05'],
    ['10', '', 'hora', '10', '00'],
    ['', '30', 'hora', '00', '30'],
    ['25', '', 'hora', '25', '00'],
    ['8', '75', 'hora', '08', '75'],
    ['0002', '', 'duracion', '02', '00'],
    ['1250', '5', 'duracion', '1250', '05'],
    ['', '', 'duracion', '', ''],
  ] as const)('al salir, %j y %j (%s) quedan %j y %j', (horas, minutos, tipo, h, m) => {
    expect(completarTiempo({ horas, minutos }, tipo)).toEqual({ horas: h, minutos: m })
  })

  it('en palabras, para el lector de pantalla', () => {
    expect(tiempoEnPalabras({ horas: '10', minutos: '00' })).toBe('10 horas 0 minutos')
    expect(tiempoEnPalabras({ horas: '01', minutos: '01' })).toBe('1 hora 1 minuto')
    expect(tiempoEnPalabras({ horas: '', minutos: '' })).toBe('')
  })
})

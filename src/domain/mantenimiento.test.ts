import {
  baseDeServicioTrasCambio,
  horasTotalesMin,
  INTERVALOS_SERVICIO_MIN,
  leerHorasYMinutos,
  ordenarServicios,
  servicioMasReciente,
  situacionDeMantenimiento,
  validarServicio,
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

describe('servicios: orden y base de servicio', () => {
  const s = (fecha: string, creadoEn: string, horasAeronaveMin: number) => ({
    fecha,
    creadoEn,
    horasAeronaveMin,
  })
  const a = s('2026-03-01', '2026-03-01T10:00:00Z', 100)
  const b = s('2026-06-01', '2026-06-01T10:00:00Z', 200)
  const c = s('2026-06-01', '2026-06-02T09:00:00Z', 250) // misma fecha que b, creado después

  it('ordena del más reciente al más antiguo, desempatando por creación', () => {
    expect(ordenarServicios([a, b, c])).toEqual([c, b, a])
    const original = [a, b, c]
    ordenarServicios(original)
    expect(original).toEqual([a, b, c])
  })

  it('el más reciente fija la base; sin servicios se deja la base actual', () => {
    expect(servicioMasReciente([a, b, c])).toBe(c)
    expect(servicioMasReciente([])).toBeNull()
    expect(baseDeServicioTrasCambio([a, b, c], 999)).toBe(250)
    expect(baseDeServicioTrasCambio([a, b], 999)).toBe(200)
    // Sin servicios: la base inicial de la aeronave.
    expect(baseDeServicioTrasCambio([], 999)).toBe(999)
  })
})

describe('validarServicio', () => {
  const base = {
    fecha: '2026-12-04',
    horasTexto: '1250:30',
    notas: '  Servicio 100 h  ',
    totalMin: 75030,
    hoy: '2026-12-04',
  }

  it('convierte a minutos y limpia las notas', () => {
    expect(validarServicio(base)).toEqual({
      ok: true,
      datos: { fecha: '2026-12-04', horasAeronaveMin: 75030, notas: 'Servicio 100 h' },
    })
  })

  it('acepta horas enteras, notas vacías y el mismo total', () => {
    expect(validarServicio({ ...base, horasTexto: '10', notas: '' })).toEqual({
      ok: true,
      datos: { fecha: '2026-12-04', horasAeronaveMin: 600, notas: null },
    })
  })

  it('rechaza fecha vacía, inexistente o futura', () => {
    expect(validarServicio({ ...base, fecha: '' })).toMatchObject({
      ok: false,
      errores: { fecha: 'Elige la fecha del servicio.' },
    })
    expect(validarServicio({ ...base, fecha: '2026-02-30' })).toMatchObject({ ok: false })
    expect(validarServicio({ ...base, fecha: '2026-12-05' })).toMatchObject({
      ok: false,
      errores: { fecha: 'La fecha del servicio no puede ser futura.' },
    })
  })

  it('rechaza horas vacías, mal escritas o mayores que las totales', () => {
    for (const horasTexto of ['', '  ', 'abc', '10:75']) {
      expect(validarServicio({ ...base, horasTexto })).toMatchObject({
        ok: false,
        errores: { horas: expect.stringContaining('H:MM') },
      })
    }
    expect(validarServicio({ ...base, horasTexto: '1250:31' })).toMatchObject({
      ok: false,
      errores: { horas: 'No pueden ser más que las horas totales de la aeronave (1250:30).' },
    })
  })

  it('rechaza notas de más de 1000 caracteres', () => {
    expect(validarServicio({ ...base, notas: 'x'.repeat(1001) })).toMatchObject({
      ok: false,
      errores: { notas: expect.stringContaining('1000') },
    })
    expect(validarServicio({ ...base, notas: 'x'.repeat(1000) }).ok).toBe(true)
  })
})

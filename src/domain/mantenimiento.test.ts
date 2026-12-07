import {
  baseDeServicioTrasCambio,
  baseDesdeFaltan,
  faltanDesdeBase,
  horasTotalesMin,
  INTERVALOS_SERVICIO_MIN,
  notaDeAjusteManual,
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

  it('acepta horas solo con números, notas vacías y el mismo total', () => {
    expect(validarServicio({ ...base, horasTexto: '1000', notas: '' })).toEqual({
      ok: true,
      datos: { fecha: '2026-12-04', horasAeronaveMin: 600, notas: null },
    })
    // Con 1 o 2 dígitos son minutos.
    expect(validarServicio({ ...base, horasTexto: '10' })).toMatchObject({
      datos: { horasAeronaveMin: 10 },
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
    for (const horasTexto of ['', '  ', 'abc']) {
      expect(validarServicio({ ...base, horasTexto })).toMatchObject({
        ok: false,
        errores: { horas: expect.stringContaining('HH:MM') },
      })
    }
    expect(validarServicio({ ...base, horasTexto: '10:75' })).toMatchObject({
      errores: { horas: 'Los minutos van de 00 a 59' },
    })
    expect(validarServicio({ ...base, horasTexto: '125075' })).toMatchObject({
      errores: { horas: 'Los minutos van de 00 a 59' },
    })
    // H-04: solo con números, los dos últimos son los minutos.
    expect(validarServicio({ ...base, horasTexto: '125030' })).toMatchObject({
      datos: { horasAeronaveMin: 75030 },
    })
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

describe('faltan para el próximo servicio (Mejoras 1)', () => {
  const h = (horas: number, minutos = 0) => horas * 60 + minutos

  it('ejemplo de Darío: HK900, servicio cada 100 h, faltan 70:00 → la base queda 30:00 horas atrás', () => {
    // Con 1250:00 h en total: desde el servicio ya van 30:00 → base 1220:00.
    expect(baseDesdeFaltan(h(1250), h(100), h(70))).toEqual({ ok: true, baseMin: h(1220) })
    // Y de vuelta: con esa base faltan 70:00.
    expect(faltanDesdeBase(h(1250), h(1220), h(100))).toBe(h(70))
  })

  it('son operaciones inversas (con minutos)', () => {
    const total = h(873, 25)
    const r = baseDesdeFaltan(total, h(50), h(12, 40))
    expect(r).toEqual({ ok: true, baseMin: total - (h(50) - h(12, 40)) })
    if (r.ok) expect(faltanDesdeBase(total, r.baseMin, h(50))).toBe(h(12, 40))
  })

  it('los extremos son válidos: 00:00 (servicio ahora) y el intervalo completo (recién hecho)', () => {
    expect(baseDesdeFaltan(h(500), h(100), 0)).toEqual({ ok: true, baseMin: h(400) })
    expect(baseDesdeFaltan(h(500), h(100), h(100))).toEqual({ ok: true, baseMin: h(500) })
  })

  it('fuera de 00:00..intervalo no vale', () => {
    for (const faltan of [-1, h(100) + 1]) {
      const r = baseDesdeFaltan(h(500), h(100), faltan)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.error).toBe('Debe estar entre 00:00 y 100:00 (el intervalo de servicio).')
    }
  })

  it('no vale si la base saldría negativa (la aeronave no ha volado tanto)', () => {
    const r = baseDesdeFaltan(h(20), h(100), h(70))
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error).toBe(
        'No cuadra con las horas totales: la aeronave tiene 20:00 y con ese valor ya habría volado 30:00 desde el último servicio.',
      )
    }
    expect(baseDesdeFaltan(h(30), h(100), h(70))).toEqual({ ok: true, baseMin: 0 })
  })

  it('faltanDesdeBase es null si el servicio está vencido o la base supera el total', () => {
    expect(faltanDesdeBase(h(1120), h(1000), h(100))).toBeNull() // vencido por 20:00
    expect(faltanDesdeBase(h(100), h(150), h(100))).toBeNull() // base mayor que el total
    expect(faltanDesdeBase(h(1100), h(1000), h(100))).toBe(0)
  })

  it('notaDeAjusteManual', () => {
    expect(notaDeAjusteManual(h(70), h(100))).toBe(
      'Ajuste manual: faltaban 70:00 para el próximo servicio (servicio cada 100 h).',
    )
  })
})

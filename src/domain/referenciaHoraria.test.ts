import {
  compararRecientesPrimero,
  DIFERENCIA_DE_COLOMBIA_CON_UTC_MIN,
  esReferenciaHoraria,
  horaEnColombia,
  minutoDeOrdenEnColombia,
  minutosEnColombiaDesdeLaFecha,
  NOMBRE_DE_REFERENCIA,
  REFERENCIA_POR_DEFECTO,
  referenciaDe,
  REFERENCIAS_HORARIAS,
} from './referenciaHoraria'

describe('referencia horaria', () => {
  it('COL o UTC; por defecto COL; Colombia es UTC − 5 h', () => {
    expect(REFERENCIAS_HORARIAS).toEqual(['COL', 'UTC'])
    expect(REFERENCIA_POR_DEFECTO).toBe('COL')
    expect(DIFERENCIA_DE_COLOMBIA_CON_UTC_MIN).toBe(-300)
    expect(NOMBRE_DE_REFERENCIA).toEqual({ COL: 'Hora local Colombia (COL)', UTC: 'UTC (Z)' })
  })

  it('reconoce los valores de la base; lo desconocido cuenta como COL', () => {
    expect(esReferenciaHoraria('UTC')).toBe(true)
    expect(esReferenciaHoraria('utc')).toBe(false)
    expect(esReferenciaHoraria(null)).toBe(false)
    expect(referenciaDe('UTC')).toBe('UTC')
    expect(referenciaDe('COL')).toBe('COL')
    expect(referenciaDe(null)).toBe('COL')
    expect(referenciaDe(undefined)).toBe('COL')
    expect(referenciaDe('Z')).toBe('COL')
  })
})

describe('horaEnColombia', () => {
  it('COL queda igual', () => {
    expect(horaEnColombia('08:10', 'COL')).toBe('08:10')
    expect(horaEnColombia('23:59', 'COL')).toBe('23:59')
  })

  it('UTC − 5 h, dando la vuelta al día', () => {
    expect(horaEnColombia('13:10', 'UTC')).toBe('08:10')
    expect(horaEnColombia('05:00', 'UTC')).toBe('00:00')
    expect(horaEnColombia('02:00', 'UTC')).toBe('21:00')
    expect(horaEnColombia('00:00', 'UTC')).toBe('19:00')
    // Los límites de la noche: 23:00 UTC = 18:00 COL y 11:00 UTC = 06:00 COL.
    expect(horaEnColombia('23:00', 'UTC')).toBe('18:00')
    expect(horaEnColombia('11:00', 'UTC')).toBe('06:00')
  })

  it('sin hora o mal escrita: null', () => {
    expect(horaEnColombia(null, 'UTC')).toBeNull()
    expect(horaEnColombia(undefined, 'COL')).toBeNull()
    expect(horaEnColombia('24:00', 'UTC')).toBeNull()
    expect(horaEnColombia('8:00', 'COL')).toBeNull()
  })
})

describe('minutosEnColombiaDesdeLaFecha (para ordenar)', () => {
  it('COL: minutos del día; UTC: 5 h menos, sin dar la vuelta', () => {
    expect(minutosEnColombiaDesdeLaFecha('08:00', 'COL')).toBe(480)
    expect(minutosEnColombiaDesdeLaFecha('13:00', 'UTC')).toBe(480)
    expect(minutosEnColombiaDesdeLaFecha('02:00', 'UTC')).toBe(-180)
    expect(minutosEnColombiaDesdeLaFecha(null, 'UTC')).toBeNull()
  })
})

describe('minutoDeOrdenEnColombia', () => {
  it('ordena por hora Colombia y deja al final los vuelos sin hora', () => {
    expect(minutoDeOrdenEnColombia('02:00', 'UTC')).toBe(-180)
    expect(minutoDeOrdenEnColombia('08:00', 'COL')).toBe(480)
    expect(minutoDeOrdenEnColombia(null, 'COL')).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('compararRecientesPrimero (Historial)', () => {
  it('fecha descendente y, en el día, hora Colombia descendente; sin hora primero', () => {
    const v = (id: string, fecha: string, hora: string | null, ref: 'COL' | 'UTC' = 'COL') => ({
      id,
      fecha,
      horaEncendido: hora,
      referenciaHoraria: ref,
    })
    const vuelos = [
      v('a', '2026-12-10', '08:00'),
      v('b', '2026-12-10', '12:00', 'UTC'), // 07:00 COL
      v('c', '2026-12-11', '01:00'),
      v('d', '2026-12-10', '14:00', 'UTC'), // 09:00 COL
      v('e', '2026-12-10', null),
      v('g', '2026-12-10', '08:00'),
      v('f', '2026-12-10', '08:00'),
    ]
    expect([...vuelos].sort(compararRecientesPrimero).map((x) => x.id)).toEqual([
      'c',
      'e',
      'd',
      'a',
      'f',
      'g',
      'b',
    ])
  })
})

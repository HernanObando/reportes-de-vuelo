import {
  DIFERENCIA_DE_COLOMBIA_CON_UTC_MIN,
  esReferenciaHoraria,
  horaEnColombia,
  minutosEnColombiaDesdeLaFecha,
  NOMBRE_DE_REFERENCIA,
  REFERENCIA_POR_DEFECTO,
  referenciaDe,
  REFERENCIAS_HORARIAS,
  referenciaSugerida,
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

describe('referenciaSugerida', () => {
  it('nacional (SK…): COL', () => {
    expect(referenciaSugerida('SKGY', 'SKPE')).toBe('COL')
    expect(referenciaSugerida('skar', ' skbo ')).toBe('COL')
  })

  it('origen o destino fuera de Colombia: UTC', () => {
    expect(referenciaSugerida('SKBO', 'KMIA')).toBe('UTC')
    expect(referenciaSugerida('MPTO', 'SKBO')).toBe('UTC')
    expect(referenciaSugerida('kmia', '')).toBe('UTC')
  })

  it('solo cuenta un código OACI completo (4 letras)', () => {
    expect(referenciaSugerida('', '')).toBe('COL')
    expect(referenciaSugerida('KMI', 'SKB')).toBe('COL')
    expect(referenciaSugerida('K1IA', 'SKBO')).toBe('COL')
  })
})

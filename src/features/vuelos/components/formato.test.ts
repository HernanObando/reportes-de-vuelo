import { formatearHoraEscrita, formatoCombustible, textoLimite } from './formato'

describe('formatearHoraEscrita', () => {
  it('inserta los dos puntos y deja solo dígitos', () => {
    expect(formatearHoraEscrita('1')).toBe('1')
    expect(formatearHoraEscrita('143')).toBe('14:3')
    expect(formatearHoraEscrita('14:30')).toBe('14:30')
    expect(formatearHoraEscrita('1a4b3c0d9')).toBe('14:30')
  })
})

describe('textoLimite', () => {
  it('alcanzar y superar', () => {
    const base = { periodo: 'dia', limiteMin: 540, porcentaje: 100, estado: 'rojo' } as const
    expect(textoLimite({ ...base, usadoMin: 540 })).toBe(
      'alcanzaría el límite del día: 9:00 de 9:00 h (100 %).',
    )
    expect(textoLimite({ ...base, usadoMin: 600, porcentaje: 111.1 })).toBe(
      'superaría el límite del día: 10:00 de 9:00 h (111 %).',
    )
  })
})

describe('formatoCombustible', () => {
  it('libras y galones con coma decimal', () => {
    expect(formatoCombustible(60, 10)).toBe('60 lb · 10 gal')
    expect(formatoCombustible(100, 14.9254)).toBe('100 lb · 14,9 gal')
  })
})

import { coincideTexto, normalizarParaBuscar } from './busqueda'

describe('normalizarParaBuscar', () => {
  it('quita tildes, mayúsculas y espacios de los extremos', () => {
    expect(normalizarParaBuscar('  Bogotá ')).toBe('bogota')
    expect(normalizarParaBuscar('ÁÉÍÓÚ Ñandú')).toBe('aeiou nandu')
  })
})

describe('coincideTexto', () => {
  it.each([
    ['', true],
    ['   ', true],
    ['skbo', true],
    ['BOGOTÁ', true],
    ['dorado', true],
    ['cali', false],
  ])('«%s» en SKBO / El Dorado, Bogotá → %s', (texto, esperado) => {
    expect(coincideTexto(texto, 'SKBO', 'El Dorado, Bogotá')).toBe(esperado)
  })

  it('sin campos solo coincide el texto vacío', () => {
    expect(coincideTexto('a')).toBe(false)
    expect(coincideTexto('')).toBe(true)
  })
})

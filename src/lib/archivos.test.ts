import { nombreDeArchivoSeguro } from './archivos'

describe('nombreDeArchivoSeguro', () => {
  it.each([
    ['Certificado médico 2026.pdf', 'Certificado-medico-2026.pdf'],
    ['Licencia_PCA (copia).PDF', 'Licencia_PCA-copia-.PDF'],
    ['  ñandú  ', 'nandu'],
    ['../../secreto.pdf', 'secreto.pdf'],
    ['...', 'archivo'],
    ['', 'archivo'],
  ])('%j → %j', (entrada, esperado) => {
    expect(nombreDeArchivoSeguro(entrada)).toBe(esperado)
  })

  it('recorta a 100 caracteres conservando la extensión', () => {
    const nombre = `${'a'.repeat(150)}.pdf`
    const seguro = nombreDeArchivoSeguro(nombre)
    expect(seguro).toHaveLength(100)
    expect(seguro.endsWith('.pdf')).toBe(true)
  })
})

import {
  ACEPTA_ARCHIVOS,
  problemaDeArchivo,
  TAMANO_MAXIMO_ARCHIVO_BYTES,
  TIPOS_DE_ARCHIVO_PERMITIDOS,
} from './archivos'

describe('archivos permitidos', () => {
  it('10 MB = 10485760 bytes, el file_size_limit de los buckets', () => {
    expect(TAMANO_MAXIMO_ARCHIVO_BYTES).toBe(10485760)
  })

  it('el selector acepta los mismos tipos que los buckets', () => {
    expect(TIPOS_DE_ARCHIVO_PERMITIDOS).toEqual(['application/pdf', 'image/jpeg', 'image/png'])
    expect(ACEPTA_ARCHIVOS).toBe('application/pdf,image/jpeg,image/png')
  })

  it.each(['application/pdf', 'image/jpeg', 'image/png'])('acepta %s', (type) => {
    expect(problemaDeArchivo({ type, size: 1000 })).toBeNull()
  })

  it.each(['image/gif', 'image/webp', 'image/heic', 'text/plain', ''])('rechaza «%s»', (type) => {
    expect(problemaDeArchivo({ type, size: 1000 })).toBe('tipo')
  })

  it('acepta 10 MB exactos y rechaza un byte más', () => {
    const type = 'application/pdf'
    expect(problemaDeArchivo({ type, size: TAMANO_MAXIMO_ARCHIVO_BYTES })).toBeNull()
    expect(problemaDeArchivo({ type, size: TAMANO_MAXIMO_ARCHIVO_BYTES + 1 })).toBe('tamano')
  })
})

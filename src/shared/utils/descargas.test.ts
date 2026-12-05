import { descargarArchivo, TIPO_XLSX } from './descargas'

describe('descargarArchivo', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('descarga con un enlace temporal y libera la URL después del clic', () => {
    vi.useFakeTimers()
    const crear = vi.fn((blob: Blob) => {
      expect(blob.type).toBe(TIPO_XLSX)
      expect(blob.size).toBe(3)
      return 'blob:prueba'
    })
    const liberar = vi.fn()
    Object.assign(URL, { createObjectURL: crear, revokeObjectURL: liberar })
    const clics: HTMLAnchorElement[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clics.push(this)
    })

    descargarArchivo('CONTROL_VUELOS_2026-12.xlsx', new Uint8Array([1, 2, 3]), TIPO_XLSX)

    expect(clics).toHaveLength(1)
    expect(clics[0].download).toBe('CONTROL_VUELOS_2026-12.xlsx')
    expect(clics[0].getAttribute('href')).toBe('blob:prueba')
    // El enlace no queda en la página.
    expect(document.querySelector('a[download]')).toBeNull()
    expect(liberar).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(liberar).toHaveBeenCalledWith('blob:prueba')
  })
})

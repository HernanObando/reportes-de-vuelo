import JSZip from 'jszip'
import { armarZip } from './zip'

describe('armarZip', () => {
  it('guarda cada archivo en su carpeta', async () => {
    const datos = await armarZip([
      { ruta: 'vuelos/2020-03-14/HK900/acta.pdf', datos: new TextEncoder().encode('acta') },
      { ruta: 'certificados/2020-03-05/Ana/curso.png', datos: new Uint8Array([1, 2, 3]) },
    ])
    const zip = await JSZip.loadAsync(datos)
    expect(Object.keys(zip.files).filter((n) => !zip.files[n].dir)).toEqual([
      'vuelos/2020-03-14/HK900/acta.pdf',
      'certificados/2020-03-05/Ana/curso.png',
    ])
    expect(await zip.file('vuelos/2020-03-14/HK900/acta.pdf')?.async('string')).toBe('acta')
    expect([
      ...((await zip.file('certificados/2020-03-05/Ana/curso.png')?.async('uint8array')) ?? []),
    ]).toEqual([1, 2, 3])
  })
})

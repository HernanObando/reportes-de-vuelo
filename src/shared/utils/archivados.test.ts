import { textoDeArchivado } from './archivados'

it('arma el texto con el paquete y la fecha en Colombia', () => {
  expect(
    textoDeArchivado({
      id: 'ar-1',
      duenoId: 'v-1',
      nombreArchivo: 'acta.pdf',
      paqueteNombre: 'documentos-2020-03.zip',
      // 00:30 UTC del 11 de diciembre = 19:30 del 10 de diciembre en Bogotá.
      archivadoEn: '2026-12-11T00:30:00Z',
    }),
  ).toBe('Documento archivado fuera de la app (paquete documentos-2020-03.zip, 10/12/2026)')
})

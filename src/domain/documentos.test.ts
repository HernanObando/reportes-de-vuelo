import { FILTRO_DOCUMENTOS_VACIO, filtrarDocumentos, type DocumentoFiltrable } from './documentos'

const doc = (nombreArchivo: string, cambios: Partial<DocumentoFiltrable>): DocumentoFiltrable => ({
  origen: 'vuelo',
  fecha: '2026-05-10',
  aeronaveId: 'av-900',
  tripulanteIds: ['ana'],
  nombreArchivo,
  ...cambios,
})

const documentos = [
  doc('sin-fecha.pdf', {
    origen: 'certificado',
    fecha: null,
    aeronaveId: null,
    tripulanteIds: ['beto'],
  }),
  doc('b.pdf', {}),
  doc('a.pdf', { tripulanteIds: ['ana', 'beto'] }),
  doc('servicio.pdf', {
    origen: 'mantenimiento',
    fecha: '2026-06-01',
    aeronaveId: 'av-901',
    tripulanteIds: [],
  }),
]

const nombres = (cambios: Partial<typeof FILTRO_DOCUMENTOS_VACIO>) =>
  filtrarDocumentos(documentos, { ...FILTRO_DOCUMENTOS_VACIO, ...cambios }).map(
    (d) => d.nombreArchivo,
  )

it('sin filtros: los más recientes primero y los sin fecha al final', () => {
  expect(nombres({})).toEqual(['servicio.pdf', 'a.pdf', 'b.pdf', 'sin-fecha.pdf'])
})

it('filtra por mes, aeronave, tripulante y origen, y se combinan', () => {
  expect(nombres({ mes: '2026-05' })).toEqual(['a.pdf', 'b.pdf'])
  expect(nombres({ aeronaveId: 'av-901' })).toEqual(['servicio.pdf'])
  expect(nombres({ tripulanteId: 'beto' })).toEqual(['a.pdf', 'sin-fecha.pdf'])
  expect(nombres({ origen: 'certificado' })).toEqual(['sin-fecha.pdf'])
  expect(nombres({ tripulanteId: 'beto', origen: 'vuelo' })).toEqual(['a.pdf'])
})

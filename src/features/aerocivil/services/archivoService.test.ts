import { estadisticaDelMes } from '@/domain/cartas'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import {
  archivarCertificacion,
  archivarPdfDelMes,
  consultarArchivoMensual,
  consultarCertificaciones,
  urlDeArchivo,
} from './archivoService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const sinNombres = { aeronaves: new Map(), tripulantes: new Map() }
const estadistica = (vuelos = 0) =>
  estadisticaDelMes(
    Array.from({ length: vuelos }, () => ({
      fecha: '2026-12-04',
      aeronaveId: 'a1',
      pilotoId: 'p1',
      copilotoId: null,
      tiempoTotalMin: 60,
      tiempoVueloMin: 50,
      tiempoVisualMin: null,
      tiempoInstrumentosMin: null,
      tipoVuelo: null,
    })),
    '2026-12',
    sinNombres,
  )
const pdf = (nombre: string) => ({ nombre, datos: new Uint8Array([37, 80, 68, 70]) })
const ahora = new Date('2026-12-05T14:00:00Z')

beforeEach(() => controlSimulado.reiniciar())

describe('archivarPdfDelMes', () => {
  it('sube a mensuales/<mes>/ y deja la foto de la estadística y una fila por tipo', async () => {
    await archivarPdfDelMes('horas_tripulacion', '2026-12', pdf('HORAS.pdf'), estadistica(2), ahora)
    expect(controlSimulado.archivos('reportes')).toEqual(['mensuales/2026-12/HORAS.pdf'])
    const [reporte] = controlSimulado.filas('reportes_mensuales')
    expect(reporte).toMatchObject({
      periodo: '2026-12-01',
      estadisticas_generadas_en: '2026-12-05T14:00:00.000Z',
    })
    expect(reporte.estadisticas).toMatchObject({ vuelos: 2, tiempoTotalMin: 120 })
    expect(controlSimulado.filas('reportes_mensuales_archivos')).toMatchObject([
      {
        reporte_id: reporte.id,
        tipo: 'horas_tripulacion',
        nombre_archivo: 'HORAS.pdf',
        ruta: 'mensuales/2026-12/HORAS.pdf',
        generado_en: '2026-12-05T14:00:00.000Z',
      },
    ])
  })

  it('regenerar reemplaza: un archivo por tipo y mes, foto actualizada; otro tipo se suma', async () => {
    await archivarPdfDelMes('horas_tripulacion', '2026-12', pdf('HORAS.pdf'), estadistica(1), ahora)
    const despues = new Date('2026-12-06T10:00:00Z')
    await archivarPdfDelMes(
      'horas_tripulacion',
      '2026-12',
      pdf('HORAS.pdf'),
      estadistica(3),
      despues,
    )
    await archivarPdfDelMes(
      'control_vuelos',
      '2026-12',
      pdf('CONTROL.pdf'),
      estadistica(3),
      despues,
    )
    expect(controlSimulado.filas('reportes_mensuales')).toHaveLength(1)
    expect(controlSimulado.filas('reportes_mensuales')[0].estadisticas).toMatchObject({ vuelos: 3 })
    expect(controlSimulado.filas('reportes_mensuales_archivos').map((a) => a.tipo)).toEqual([
      'horas_tripulacion',
      'control_vuelos',
    ])
    expect(controlSimulado.archivos('reportes').sort()).toEqual([
      'mensuales/2026-12/CONTROL.pdf',
      'mensuales/2026-12/HORAS.pdf',
    ])
  })

  it('si el tipo tenía un archivo con otro nombre, lo borra del bucket', async () => {
    await archivarPdfDelMes('carta_estadistica', '2026-12', pdf('VIEJO.pdf'), estadistica(), ahora)
    await archivarPdfDelMes('carta_estadistica', '2026-12', pdf('NUEVO.pdf'), estadistica(), ahora)
    expect(controlSimulado.archivos('reportes')).toEqual(['mensuales/2026-12/NUEVO.pdf'])
    expect(controlSimulado.filas('reportes_mensuales_archivos')).toMatchObject([
      { nombre_archivo: 'NUEVO.pdf', ruta: 'mensuales/2026-12/NUEVO.pdf' },
    ])
  })

  it('errores en español: sin permiso para subir y fallas de la base', async () => {
    controlSimulado.fallarStorage('reportes', 'upload', { statusCode: '403', message: 'denied' })
    await expect(
      archivarPdfDelMes('control_vuelos', '2026-12', pdf('C.pdf'), estadistica(), ahora),
    ).rejects.toThrow('Solo el director y el admin pueden archivar reportes.')
    controlSimulado.fallar('reportes_mensuales', 'upsert', errorPostgrest('42501', 'rls'))
    await expect(
      archivarPdfDelMes('control_vuelos', '2026-12', pdf('C.pdf'), estadistica(), ahora),
    ).rejects.toThrow('Solo el director y el admin pueden archivar reportes.')
    controlSimulado.fallar('reportes_mensuales_archivos', 'select', errorPostgrest('08006', 'x'))
    await expect(
      archivarPdfDelMes('control_vuelos', '2026-12', pdf('C.pdf'), estadistica(), ahora),
    ).rejects.toThrow()
    controlSimulado.fallar('reportes_mensuales_archivos', 'upsert', errorPostgrest('42501', 'rls'))
    await expect(
      archivarPdfDelMes('control_vuelos', '2026-12', pdf('C.pdf'), estadistica(), ahora),
    ).rejects.toThrow('Solo el director y el admin pueden archivar reportes.')
  })
})

describe('archivarCertificacion', () => {
  it('documento nuevo cada vez en documentos/<id>/, con su categoría y fecha', async () => {
    await archivarCertificacion(pdf('CERT.pdf'), '2026-12-05')
    await archivarCertificacion(pdf('CERT.pdf'), '2026-12-05')
    const filas = controlSimulado.filas('documentos')
    expect(filas).toHaveLength(2)
    for (const f of filas) {
      expect(f).toMatchObject({
        nombre: 'CERT.pdf',
        categoria: 'Certificación de horas',
        fecha: '2026-12-05',
        ruta: `documentos/${String(f.id)}/CERT.pdf`,
      })
    }
    expect(controlSimulado.archivos('reportes').sort()).toEqual(filas.map((f) => f.ruta).sort())
  })

  it('la que pide el tripulante va a su carpeta y queda marcada; la de la Dirección no', async () => {
    await archivarCertificacion(pdf('CERT.pdf'), '2026-12-05', 'p1')
    await archivarCertificacion(pdf('CERT.pdf'), '2026-12-05')
    const [propia, deDireccion] = controlSimulado.filas('documentos')
    expect(propia).toMatchObject({
      tripulante_solicitante_id: 'p1',
      ruta: `documentos/solicitadas/p1/${String(propia.id)}/CERT.pdf`,
    })
    expect(deDireccion.tripulante_solicitante_id).toBeNull()
    expect((await consultarCertificaciones()).map((c) => c.solicitadaPorTripulante).sort()).toEqual(
      [false, true],
    )
  })

  it('si la fila falla, borra el archivo subido', async () => {
    controlSimulado.fallar('documentos', 'insert', errorPostgrest('42501', 'rls'))
    await expect(archivarCertificacion(pdf('CERT.pdf'), '2026-12-05')).rejects.toThrow(
      'Solo el director y el admin pueden archivar reportes.',
    )
    expect(controlSimulado.archivos('reportes')).toEqual([])
  })
})

describe('consultas del archivo', () => {
  it('meses del más reciente al más antiguo con sus archivos', async () => {
    await archivarPdfDelMes('control_vuelos', '2026-11', pdf('C11.pdf'), estadistica(), ahora)
    await archivarPdfDelMes('control_vuelos', '2026-12', pdf('C12.pdf'), estadistica(), ahora)
    await archivarPdfDelMes('horas_tripulacion', '2026-12', pdf('H12.pdf'), estadistica(), ahora)
    const meses = await consultarArchivoMensual()
    expect(meses.map((m) => [m.anioMes, m.archivos.map((a) => a.nombre)])).toEqual([
      ['2026-12', ['C12.pdf', 'H12.pdf']],
      ['2026-11', ['C11.pdf']],
    ])
    expect(meses[0].archivos[0]).toEqual({
      tipo: 'control_vuelos',
      nombre: 'C12.pdf',
      ruta: 'mensuales/2026-12/C12.pdf',
      generadoEn: '2026-12-05T14:00:00.000Z',
    })
    controlSimulado.fallar('reportes_mensuales', 'select', errorPostgrest('08006', 'x'))
    await expect(consultarArchivoMensual()).rejects.toThrow()
    controlSimulado.fallar('reportes_mensuales_archivos', 'select', errorPostgrest('08006', 'x'))
    await expect(consultarArchivoMensual()).rejects.toThrow()
  })

  it('solo las certificaciones, de la más reciente a la más antigua', async () => {
    controlSimulado.sembrar('documentos', [
      {
        id: 'd1',
        nombre: 'A.pdf',
        categoria: 'Certificación de horas',
        fecha: '2026-11-02',
        ruta: 'documentos/d1/A.pdf',
        created_at: '2026-11-02T10:00:00Z',
      },
      {
        id: 'd2',
        nombre: 'Otro.pdf',
        categoria: 'Otro',
        fecha: '2026-12-01',
        ruta: 'documentos/d2/Otro.pdf',
        created_at: '2026-12-01T10:00:00Z',
      },
      {
        id: 'd3',
        nombre: 'B.pdf',
        categoria: 'Certificación de horas',
        fecha: '2026-12-03',
        ruta: 'documentos/d3/B.pdf',
        created_at: '2026-12-03T10:00:00Z',
      },
    ])
    expect(await consultarCertificaciones()).toEqual([
      {
        id: 'd3',
        nombre: 'B.pdf',
        fecha: '2026-12-03',
        ruta: 'documentos/d3/B.pdf',
        solicitadaPorTripulante: false,
        firmadaPorElDirector: false,
      },
      {
        id: 'd1',
        nombre: 'A.pdf',
        fecha: '2026-11-02',
        ruta: 'documentos/d1/A.pdf',
        solicitadaPorTripulante: false,
        firmadaPorElDirector: false,
      },
    ])
    controlSimulado.fallar('documentos', 'select', errorPostgrest('08006', 'x'))
    await expect(consultarCertificaciones()).rejects.toThrow()
  })

  it('con tripulante, solo las que pidió él', async () => {
    await archivarCertificacion(pdf('MIA.pdf'), '2026-12-05', 'p1')
    await archivarCertificacion(pdf('AJENA.pdf'), '2026-12-05', 'p2')
    await archivarCertificacion(pdf('DIRECCION.pdf'), '2026-12-05')
    expect((await consultarCertificaciones('p1')).map((c) => c.nombre)).toEqual(['MIA.pdf'])
    expect(await consultarCertificaciones()).toHaveLength(3)
  })

  it('la firmada por el Director al aprobar una solicitud se marca como firmada, no como pedida', async () => {
    const firmada = await archivarCertificacion(pdf('FIRMADA.pdf'), '2026-12-06', 'p1')
    await archivarCertificacion(pdf('PEDIDA.pdf'), '2026-12-05', 'p1')
    controlSimulado.sembrar('solicitudes_certificado', [
      { id: 's1', estado: 'aprobada', documento_id: firmada },
      { id: 's2', estado: 'rechazada', documento_id: null },
    ])
    expect(
      (await consultarCertificaciones('p1')).map((c) => [
        c.nombre,
        c.solicitadaPorTripulante,
        c.firmadaPorElDirector,
      ]),
    ).toEqual([
      ['FIRMADA.pdf', false, true],
      ['PEDIDA.pdf', true, false],
    ])
    controlSimulado.fallar('solicitudes_certificado', 'select', errorPostgrest('08006', 'x'))
    await expect(consultarCertificaciones('p1')).rejects.toThrow()
  })

  it('URL temporal para ver o descargar; sin archivo, mensaje claro', async () => {
    controlSimulado.sembrarArchivos('reportes', ['mensuales/2026-12/C.pdf'])
    expect(await urlDeArchivo('mensuales/2026-12/C.pdf')).toBe(
      'https://simulado.test/reportes/mensuales/2026-12/C.pdf?expira=60',
    )
    expect(await urlDeArchivo('mensuales/2026-12/C.pdf', 'C.pdf')).toContain('&download=C.pdf')
    await expect(urlDeArchivo('mensuales/2026-12/NO.pdf')).rejects.toThrow(
      'El archivo ya no existe.',
    )
    await expect(urlDeArchivo('')).rejects.toThrow('El archivo ya no existe.')
  })
})

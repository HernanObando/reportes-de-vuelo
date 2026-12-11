import JSZip from 'jszip'
import { controlSimulado, errorPostgrest, errorStorage } from '@/test/supabaseSimulado'
import type { MesParaArchivar } from '../types'
import {
  archivarMes,
  consultarRetencion,
  descargarCopia,
  mantenerPorAhora,
} from './retencionService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const HOY = '2026-12-10'
const ADMIN = 'u-admin'

/** Fila de documentos_archivables. */
const archivable = (
  id: string,
  dueno: Partial<Record<'vuelo_id' | 'servicio_id' | 'certificado_id', string>>,
  cambios: Record<string, unknown> = {},
) => ({
  adjunto_id: id,
  bucket: 'vuelos-adjuntos',
  ruta: `r/${id}`,
  nombre_archivo: `${id}.pdf`,
  tamano_bytes: 1024 * 1024,
  vuelo_id: null,
  servicio_id: null,
  certificado_id: null,
  fecha: '2020-03-14',
  ...dueno,
  ...cambios,
})

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.conSesion('admin')
  controlSimulado.sembrar('aeronaves', [{ id: 'av-900', matricula: 'HK900' }])
  controlSimulado.sembrar('tripulantes_directorio', [{ id: 't-ana', nombre: 'Ana Rojas' }])
  controlSimulado.sembrar('vuelos', [
    {
      id: 'v-viejo',
      fecha: '2020-03-14',
      aeronave_id: 'av-900',
      piloto_id: 't-ana',
      copiloto_id: null,
      origen: 'SKAR',
      destino: 'SKBO',
    },
    {
      id: 'v-reciente',
      fecha: '2026-11-02',
      aeronave_id: 'av-900',
      piloto_id: 't-ana',
      copiloto_id: null,
      origen: 'SKAR',
      destino: 'SKBO',
    },
  ])
  controlSimulado.sembrar('servicios_mantenimiento', [
    { id: 's-viejo', aeronave_id: 'av-900', fecha: '2020-03-02', tipo: 'servicio' },
    { id: 's-abril', aeronave_id: 'av-900', fecha: '2020-04-02', tipo: 'servicio' },
  ])
  controlSimulado.sembrar('tripulante_certificados', [
    {
      id: 'c-viejo',
      tripulante_id: 't-ana',
      tipo: 'medico',
      fecha: '2020-03-05',
      nombre_curso: null,
    },
  ])
  controlSimulado.sembrar('adjuntos', [
    {
      id: 'a1',
      vuelo_id: 'v-viejo',
      bucket: 'vuelos-adjuntos',
      ruta: 'r/a1',
      nombre_archivo: 'a1.pdf',
    },
    { id: 'a2', servicio_id: 's-viejo', bucket: 'b', ruta: 'r/a2', nombre_archivo: 'a2.pdf' },
    { id: 'a3', certificado_id: 'c-viejo', bucket: 'b', ruta: 'r/a3', nombre_archivo: 'a3.pdf' },
    { id: 'a4', vuelo_id: 'v-reciente', bucket: 'b', ruta: 'r/a4', nombre_archivo: 'a4.pdf' },
    { id: 'a5', servicio_id: 's-abril', bucket: 'b', ruta: 'r/a5', nombre_archivo: 'a5.pdf' },
  ])
  controlSimulado.definirFuncion('documentos_archivables', (argumentos) => {
    const { p_mes } = argumentos as { p_mes: string }
    if (p_mes !== '2020-03') return [] // abril: el certificado vigente no se archiva, por ejemplo
    return [
      archivable('a1', { vuelo_id: 'v-viejo' }),
      archivable('a2', { servicio_id: 's-viejo' }, { fecha: '2020-03-02', tamano_bytes: null }),
      archivable('a3', { certificado_id: 'c-viejo' }, { fecha: '2020-03-05' }),
      // Un adjunto que ya no está en la lista de Documentos (por ejemplo, se borró su dueño).
      archivable('a9', { certificado_id: 'c-otro' }, { fecha: '2020-03-06' }),
      archivable('a8', { vuelo_id: 'v-otro' }, { fecha: '2020-03-07' }),
    ]
  })
})

describe('consultarRetencion', () => {
  it('arma los meses vencidos con su carpeta, tamaño y paquete pendiente', async () => {
    controlSimulado.sembrar('paquetes_de_documentos', [
      {
        id: 'p-viejo',
        mes: '2020-03',
        nombre_archivo: 'documentos-2020-03.zip',
        adjunto_ids: ['a1'],
        created_at: '2026-12-09T10:00:00Z',
        created_by: ADMIN,
        aplicado_en: null,
      },
      {
        id: 'p-nuevo',
        mes: '2020-03',
        nombre_archivo: 'documentos-2020-03.zip',
        adjunto_ids: ['a1', 'a2', 'a3', 'a9', 'a8'],
        created_at: '2026-12-10T10:00:00Z',
        created_by: ADMIN,
        aplicado_en: null,
      },
    ])
    const meses = await consultarRetencion(HOY, ADMIN)
    expect(meses).toHaveLength(1) // abril no tiene nada que archivar
    const [marzo] = meses
    expect(marzo.mes).toBe('2020-03')
    expect(marzo.bytes).toBe(4 * 1024 * 1024)
    expect(marzo.documentos.map((d) => [d.origen, d.carpeta, d.tamanoBytes])).toEqual([
      ['vuelo', 'HK900', 1024 * 1024],
      ['mantenimiento', 'HK900', 0],
      ['certificado', 'Ana Rojas', 1024 * 1024],
      ['certificado', 'sin-tripulante', 1024 * 1024],
      ['vuelo', 'sin-aeronave', 1024 * 1024],
    ])
    expect(marzo.paquete).toEqual({
      id: 'p-nuevo',
      nombreArchivo: 'documentos-2020-03.zip',
      creadoEn: '2026-12-10T10:00:00Z',
      documentos: 5,
      propio: true,
      descargadoPor: null,
    })
  })

  it('si la copia la descargó otra persona, dice quién y no es propia', async () => {
    controlSimulado.sembrar('perfiles', [{ id: 'u-director', nombre: 'Prueba Director' }])
    controlSimulado.sembrar('paquetes_de_documentos', [
      {
        id: 'p-director',
        mes: '2020-03',
        nombre_archivo: 'documentos-2020-03.zip',
        adjunto_ids: ['a1'],
        created_at: '2026-12-10T10:00:00Z',
        created_by: 'u-director',
        aplicado_en: null,
      },
      {
        id: 'p-sin-autor',
        mes: '2020-04',
        nombre_archivo: 'documentos-2020-04.zip',
        adjunto_ids: ['a5'],
        created_at: '2026-12-10T10:00:00Z',
        created_by: null,
        aplicado_en: null,
      },
    ])
    const [marzo] = await consultarRetencion(HOY, ADMIN)
    expect(marzo.paquete).toMatchObject({
      id: 'p-director',
      propio: false,
      descargadoPor: 'Prueba Director',
    })
  })

  it('si el nombre de quien descargó no se conoce, queda en null', async () => {
    controlSimulado.sembrar('paquetes_de_documentos', [
      {
        id: 'p-otro',
        mes: '2020-03',
        nombre_archivo: 'documentos-2020-03.zip',
        adjunto_ids: ['a1'],
        created_at: '2026-12-10T10:00:00Z',
        created_by: 'u-borrado',
        aplicado_en: null,
      },
    ])
    const [marzo] = await consultarRetencion(HOY, ADMIN)
    expect(marzo.paquete).toMatchObject({ propio: false, descargadoPor: null })
  })

  it('si no se pueden leer los nombres, avisa', async () => {
    controlSimulado.sembrar('paquetes_de_documentos', [
      {
        id: 'p-otro',
        mes: '2020-03',
        nombre_archivo: 'documentos-2020-03.zip',
        adjunto_ids: ['a1'],
        created_at: '2026-12-10T10:00:00Z',
        created_by: 'u-director',
        aplicado_en: null,
      },
    ])
    controlSimulado.fallar('perfiles', 'select', errorPostgrest('42501'))
    await expect(consultarRetencion(HOY, ADMIN)).rejects.toThrow(
      'Solo el director de operaciones o el administrador pueden archivar documentos.',
    )
  })

  it('no consulta nada más si ningún documento cumplió el plazo', async () => {
    controlSimulado.vaciar('adjuntos')
    expect(await consultarRetencion(HOY, ADMIN)).toEqual([])
  })

  it('omite el mes con «Mantener por ahora» vigente', async () => {
    controlSimulado.sembrar('retencion_pospuesta', [{ mes: '2020-03', hasta: '2027-01-01' }])
    expect(await consultarRetencion(HOY, ADMIN)).toEqual([])
    expect(await consultarRetencion('2027-01-01', ADMIN)).toHaveLength(1)
  })

  it('sin paquete pendiente, «Eliminar» no tiene paquete', async () => {
    const [marzo] = await consultarRetencion(HOY, ADMIN)
    expect(marzo.paquete).toBeNull()
  })

  it('muestra tal cual los mensajes propios de la base y traduce el resto', async () => {
    controlSimulado.fallarFuncion(
      'documentos_archivables',
      errorPostgrest('P0001', 'Mes no válido'),
    )
    await expect(consultarRetencion(HOY, ADMIN)).rejects.toThrow('Mes no válido')
    controlSimulado.fallarFuncion('documentos_archivables', errorPostgrest('42501'))
    await expect(consultarRetencion(HOY, ADMIN)).rejects.toThrow(
      'Solo el director de operaciones o el administrador pueden archivar documentos.',
    )
  })
})

const marzo = (): MesParaArchivar => ({
  mes: '2020-03',
  bytes: 0,
  paquete: null,
  documentos: [
    {
      adjuntoId: 'a1',
      bucket: 'vuelos-adjuntos',
      ruta: 'r/a1',
      nombreArchivo: 'acta.pdf',
      tamanoBytes: 10,
      origen: 'vuelo',
      fecha: '2020-03-14',
      carpeta: 'HK900',
    },
    {
      adjuntoId: 'a2',
      bucket: 'vuelos-adjuntos',
      ruta: 'r/a2',
      nombreArchivo: 'acta.pdf',
      tamanoBytes: 10,
      origen: 'vuelo',
      fecha: '2020-03-14',
      carpeta: 'HK900',
    },
    {
      adjuntoId: 'a3',
      bucket: 'tripulacion-certificados',
      ruta: 'r/a3',
      nombreArchivo: 'medico.pdf',
      tamanoBytes: 10,
      origen: 'certificado',
      fecha: '2020-03-05',
      carpeta: 'Ana Rojas',
    },
  ],
})

describe('descargarCopia', () => {
  beforeEach(() => {
    controlSimulado.sembrarArchivos('vuelos-adjuntos', ['r/a1', 'r/a2'])
    controlSimulado.sembrarArchivos('tripulacion-certificados', ['r/a3'])
  })

  it('arma el ZIP por carpetas y registra el paquete', async () => {
    const copia = await descargarCopia(marzo())
    expect(copia.nombreArchivo).toBe('documentos-2020-03.zip')
    const zip = await JSZip.loadAsync(copia.datos)
    expect(Object.keys(zip.files).filter((n) => !zip.files[n].dir)).toEqual([
      'vuelos/2020-03-14/HK900/acta.pdf',
      'vuelos/2020-03-14/HK900/acta (2).pdf',
      'certificados/2020-03-05/Ana Rojas/medico.pdf',
    ])
    expect(await zip.file('certificados/2020-03-05/Ana Rojas/medico.pdf')?.async('string')).toBe(
      'contenido de tripulacion-certificados/r/a3',
    )
    expect(controlSimulado.filas('paquetes_de_documentos')).toEqual([
      expect.objectContaining({
        mes: '2020-03',
        nombre_archivo: 'documentos-2020-03.zip',
        adjunto_ids: ['a1', 'a2', 'a3'],
        bytes: copia.datos.byteLength,
      }),
    ])
  })

  it('si falta un archivo no arma ni registra nada', async () => {
    controlSimulado.fallarStorage('tripulacion-certificados', 'download', errorStorage(404))
    await expect(descargarCopia(marzo())).rejects.toThrow(
      'No se encontró «medico.pdf» en el servidor. No se armó la copia.',
    )
    expect(controlSimulado.filas('paquetes_de_documentos')).toEqual([])
  })

  it('si no se puede registrar el paquete, avisa', async () => {
    controlSimulado.fallar('paquetes_de_documentos', 'insert', errorPostgrest('42501'))
    await expect(descargarCopia(marzo())).rejects.toThrow(
      'Solo el director de operaciones o el administrador pueden archivar documentos.',
    )
  })
})

describe('archivarMes', () => {
  beforeEach(() => {
    controlSimulado.sembrarArchivos('vuelos-adjuntos', ['r/a1', 'r/a2'])
    controlSimulado.sembrarArchivos('tripulacion-certificados', ['r/a3'])
    controlSimulado.definirFuncion('archivar_documentos', () => [
      { bucket: 'vuelos-adjuntos', ruta: 'r/a1' },
      { bucket: 'tripulacion-certificados', ruta: 'r/a3' },
      { bucket: 'vuelos-adjuntos', ruta: 'r/a2' },
    ])
  })

  it('aplica el paquete y borra los archivos de cada bucket', async () => {
    expect(await archivarMes('p-1')).toEqual({ eliminados: 3, archivosSinBorrar: 0 })
    expect(controlSimulado.archivos('vuelos-adjuntos')).toEqual([])
    expect(controlSimulado.archivos('tripulacion-certificados')).toEqual([])
  })

  it('cuenta los archivos que Storage no borró', async () => {
    controlSimulado.fallarStorage('vuelos-adjuntos', 'remove', errorStorage(500))
    expect(await archivarMes('p-1')).toEqual({ eliminados: 3, archivosSinBorrar: 2 })
  })

  it('muestra el mensaje de la base si el paquete ya no coincide', async () => {
    controlSimulado.fallarFuncion(
      'archivar_documentos',
      errorPostgrest('P0001', 'El paquete ya no coincide, descárgalo de nuevo'),
    )
    await expect(archivarMes('p-1')).rejects.toThrow(
      'El paquete ya no coincide, descárgalo de nuevo',
    )
    expect(controlSimulado.archivos('vuelos-adjuntos')).toHaveLength(2)
  })

  it('sin filas devueltas no borra nada', async () => {
    controlSimulado.definirFuncion('archivar_documentos', () => null)
    expect(await archivarMes('p-1')).toEqual({ eliminados: 0, archivosSinBorrar: 0 })
  })
})

describe('mantenerPorAhora', () => {
  it('guarda hasta el día 1 del mes siguiente y reemplaza el aplazamiento anterior', async () => {
    await mantenerPorAhora('2020-03', '2026-11-20')
    await mantenerPorAhora('2020-03', HOY)
    expect(controlSimulado.filas('retencion_pospuesta')).toEqual([
      expect.objectContaining({ mes: '2020-03', hasta: '2027-01-01' }),
    ])
  })

  it('avisa si no se pudo guardar', async () => {
    controlSimulado.fallar('retencion_pospuesta', 'upsert', errorPostgrest('42501'))
    await expect(mantenerPorAhora('2020-03', HOY)).rejects.toThrow(
      'Solo el director de operaciones o el administrador pueden archivar documentos.',
    )
  })
})

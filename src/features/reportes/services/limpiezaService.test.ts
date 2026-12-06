import { ErrorDeDatos } from '@/lib/errores'
import { controlSimulado, errorPostgrest, errorStorage } from '@/test/supabaseSimulado'
import { borrarHuerfanos, buscarHuerfanos } from './limpiezaService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const AHORA = new Date('2026-12-06T12:00:00Z')
const VIEJO = { tamano: 2048, creado: '2026-12-01T10:00:00.000Z' }

/** Un archivo con fila de cada tipo y varios sin fila. */
function sembrar() {
  controlSimulado.sembrar('adjuntos', [
    { bucket: 'vuelos-adjuntos', ruta: 'v1/a.pdf' },
    { bucket: 'mantenimiento-adjuntos', ruta: 's1/b.pdf' },
    { bucket: 'tripulacion-certificados', ruta: 'c1/c.pdf' },
  ])
  controlSimulado.sembrar('documentos', [{ ruta: 'documentos/d1/cert.pdf' }])
  controlSimulado.sembrar('reportes_mensuales_archivos', [{ ruta: 'mensuales/2026-12/X.pdf' }])
  controlSimulado.sembrar('respaldos', [{ ruta: 'r1.json' }])
  controlSimulado.sembrarArchivos(
    'vuelos-adjuntos',
    ['v1/a.pdf', 'v1/suelto.pdf', 'v2/otro.pdf'],
    VIEJO,
  )
  controlSimulado.sembrarArchivos('mantenimiento-adjuntos', ['s1/b.pdf'], VIEJO)
  controlSimulado.sembrarArchivos('tripulacion-certificados', ['c1/c.pdf', 'c9/x.pdf'], VIEJO)
  controlSimulado.sembrarArchivos(
    'reportes',
    ['documentos/d1/cert.pdf', 'mensuales/2026-12/X.pdf', 'mensuales/2026-11/viejo.pdf'],
    VIEJO,
  )
  controlSimulado.sembrarArchivos('respaldos', ['r1.json', 'r2.json'], VIEJO)
}

beforeEach(() => controlSimulado.reiniciar())

describe('buscarHuerfanos', () => {
  it('lista solo los archivos sin fila, de todos los buckets, con tamaño y fecha', async () => {
    sembrar()
    const huerfanos = await buscarHuerfanos(AHORA)
    expect(huerfanos.map((h) => `${h.bucket}/${h.ruta}`)).toEqual([
      'reportes/mensuales/2026-11/viejo.pdf',
      'respaldos/r2.json',
      'tripulacion-certificados/c9/x.pdf',
      'vuelos-adjuntos/v1/suelto.pdf',
      'vuelos-adjuntos/v2/otro.pdf',
    ])
    expect(huerfanos[0]).toEqual({
      bucket: 'reportes',
      ruta: 'mensuales/2026-11/viejo.pdf',
      tamanoBytes: 2048,
      creado: '2026-12-01T10:00:00.000Z',
    })
  })

  it('no lista un archivo recién subido (puede ser una subida en curso)', async () => {
    controlSimulado.sembrarArchivos('reportes', ['mensuales/2026-12/nuevo.pdf'], {
      tamano: 5,
      creado: '2026-12-06T11:55:00.000Z',
    })
    expect(await buscarHuerfanos(AHORA)).toEqual([])
  })

  it('un bucket vacío no da huérfanos', async () => {
    expect(await buscarHuerfanos(AHORA)).toEqual([])
  })

  it('toma el tamaño y la fecha del listado del bucket', async () => {
    controlSimulado.sembrarArchivos('reportes', ['x.pdf'], VIEJO)
    const [h] = await buscarHuerfanos(AHORA)
    expect(h.tamanoBytes).toBe(2048)
  })

  it('lista más de 1000 archivos por páginas', async () => {
    controlSimulado.sembrarArchivos(
      'respaldos',
      Array.from({ length: 1001 }, (_, i) => `r${String(i).padStart(4, '0')}.json`),
      VIEJO,
    )
    expect(await buscarHuerfanos(AHORA)).toHaveLength(1001)
  })

  it('si no puede listar un bucket, lanza y no deja borrar nada a ciegas', async () => {
    controlSimulado.fallarStorage('reportes', 'list', errorStorage(500))
    await expect(buscarHuerfanos(AHORA)).rejects.toBeInstanceOf(ErrorDeDatos)
  })

  it.each(['adjuntos', 'documentos', 'reportes_mensuales_archivos', 'respaldos'])(
    'si no puede leer las filas de %s, lanza (nunca se lista con filas incompletas)',
    async (tabla) => {
      sembrar()
      controlSimulado.fallar(tabla, 'select', errorPostgrest('42501'))
      await expect(buscarHuerfanos(AHORA)).rejects.toBeInstanceOf(ErrorDeDatos)
    },
  )
})

describe('borrarHuerfanos', () => {
  const objeto = (bucket: string, ruta: string) => ({
    bucket,
    ruta,
    tamanoBytes: 1,
    creado: null,
  })

  it('borra los elegidos de cada bucket y deja los demás', async () => {
    sembrar()
    const r = await borrarHuerfanos([
      objeto('vuelos-adjuntos', 'v1/suelto.pdf'),
      objeto('respaldos', 'r2.json'),
    ])
    expect(r).toEqual({ borrados: 2, sinBorrar: 0 })
    expect(controlSimulado.archivos('vuelos-adjuntos')).toEqual(['v1/a.pdf', 'v2/otro.pdf'])
    expect(controlSimulado.archivos('respaldos')).toEqual(['r1.json'])
  })

  it('NUNCA borra un archivo que tiene fila, aunque venga elegido', async () => {
    sembrar()
    const r = await borrarHuerfanos([
      objeto('vuelos-adjuntos', 'v1/a.pdf'), // con fila en adjuntos
      objeto('reportes', 'documentos/d1/cert.pdf'), // con fila en documentos
      objeto('reportes', 'mensuales/2026-12/X.pdf'), // con fila en archivos mensuales
      objeto('respaldos', 'r1.json'), // con fila en respaldos
      objeto('vuelos-adjuntos', 'v2/otro.pdf'), // huérfano
    ])
    expect(r).toEqual({ borrados: 1, sinBorrar: 4 })
    expect(controlSimulado.archivos('vuelos-adjuntos')).toEqual(['v1/a.pdf', 'v1/suelto.pdf'])
    expect(controlSimulado.archivos('reportes')).toHaveLength(3)
    expect(controlSimulado.archivos('respaldos')).toEqual(['r1.json', 'r2.json'])
  })

  it('la misma ruta con fila en otro bucket no protege al archivo', async () => {
    controlSimulado.sembrar('adjuntos', [{ bucket: 'vuelos-adjuntos', ruta: 'x/a.pdf' }])
    controlSimulado.sembrarArchivos('mantenimiento-adjuntos', ['x/a.pdf'], VIEJO)
    const r = await borrarHuerfanos([objeto('mantenimiento-adjuntos', 'x/a.pdf')])
    expect(r).toEqual({ borrados: 1, sinBorrar: 0 })
  })

  it('cuenta lo que Storage no dejó borrar', async () => {
    sembrar()
    controlSimulado.fallarStorage('respaldos', 'remove', errorStorage(500))
    const r = await borrarHuerfanos([
      objeto('respaldos', 'r2.json'),
      objeto('vuelos-adjuntos', 'v2/otro.pdf'),
    ])
    expect(r).toEqual({ borrados: 1, sinBorrar: 1 })
    expect(controlSimulado.archivos('respaldos')).toContain('r2.json')
  })

  it('sin elegidos no hace nada', async () => {
    expect(await borrarHuerfanos([])).toEqual({ borrados: 0, sinBorrar: 0 })
  })

  it('si no puede leer las filas, no borra nada', async () => {
    sembrar()
    controlSimulado.fallar('adjuntos', 'select', errorPostgrest('42501'))
    await expect(borrarHuerfanos([objeto('respaldos', 'r2.json')])).rejects.toBeInstanceOf(
      ErrorDeDatos,
    )
    expect(controlSimulado.archivos('respaldos')).toEqual(['r1.json', 'r2.json'])
  })
})

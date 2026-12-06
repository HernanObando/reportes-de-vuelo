import { TABLAS_DEL_RESPALDO } from '@/domain/respaldos'
import { ErrorDeDatos } from '@/lib/errores'
import { controlSimulado, errorPostgrest, errorStorage } from '@/test/supabaseSimulado'
import {
  borrarRespaldo,
  BUCKET_RESPALDOS,
  crearRespaldo,
  listarRespaldos,
  urlDeRespaldo,
} from './respaldosService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const AHORA = new Date('2026-12-07T03:05:00Z') // 22:05 del 6 de diciembre en Bogotá

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.sembrar('aeronaves', [{ id: 'a1', matricula: 'HK900' }])
  controlSimulado.sembrar('tripulantes', [
    { id: 'p1', nombre: 'PRUEBA Piloto' },
    { id: 'p2', nombre: 'PRUEBA Copiloto' },
  ])
})

describe('crearRespaldo', () => {
  it('arma el JSON con todas las tablas, lo guarda en el bucket y deja su fila', async () => {
    const r = await crearRespaldo('  antes de importar  ', AHORA)
    expect(r.nombre).toBe('respaldo-2026-12-06-2205.json')
    expect(r.errorAlGuardar).toBeNull()
    const contenido = JSON.parse(new TextDecoder().decode(r.datos))
    expect(contenido).toMatchObject({
      aplicacion: 'reportes-vuelo',
      version: 1,
      creado: '2026-12-07T03:05:00.000Z',
    })
    expect(Object.keys(contenido.tablas)).toEqual([...TABLAS_DEL_RESPALDO])
    expect(contenido.conteos).toMatchObject({ aeronaves: 1, tripulantes: 2, vuelos: 0 })
    expect(contenido.tablas.tripulantes.map((t: { nombre: string }) => t.nombre)).toEqual([
      'PRUEBA Piloto',
      'PRUEBA Copiloto',
    ])
    expect(r.totalFilas).toBe(3)

    const [fila] = controlSimulado.filas('respaldos')
    expect(r.respaldo).toEqual({
      id: fila.id,
      fecha: '2026-12-07T03:05:00.000Z',
      nota: 'antes de importar',
      ruta: `${fila.id}.json`,
      tamanoBytes: r.datos.byteLength,
    })
    expect(controlSimulado.archivos(BUCKET_RESPALDOS)).toEqual([`${fila.id}.json`])
    expect(fila.tamano_bytes).toBe(r.datos.byteLength)
  })

  it('sin nota guarda null', async () => {
    const r = await crearRespaldo('   ', AHORA)
    expect(r.respaldo?.nota).toBeNull()
  })

  it('si no se puede subir al servidor, devuelve el archivo y el motivo; no deja fila', async () => {
    controlSimulado.fallarStorage(BUCKET_RESPALDOS, 'upload', errorStorage(403, 'denegado'))
    const r = await crearRespaldo(null, AHORA)
    expect(r.datos.byteLength).toBeGreaterThan(0)
    expect(r.respaldo).toBeNull()
    expect(r.errorAlGuardar).toBeTruthy()
    expect(controlSimulado.filas('respaldos')).toEqual([])
  })

  it('si falla la fila, borra el archivo subido y devuelve el motivo', async () => {
    controlSimulado.fallar('respaldos', 'insert', errorPostgrest('42501'))
    const r = await crearRespaldo(null, AHORA)
    expect(r.respaldo).toBeNull()
    expect(r.errorAlGuardar).toBeTruthy()
    expect(controlSimulado.archivos(BUCKET_RESPALDOS)).toEqual([])
  })

  it('si no puede leer una tabla, no crea nada y lo informa', async () => {
    controlSimulado.fallar('vuelos', 'select', errorPostgrest('42501'))
    await expect(crearRespaldo(null, AHORA)).rejects.toBeInstanceOf(ErrorDeDatos)
    expect(controlSimulado.archivos(BUCKET_RESPALDOS)).toEqual([])
    expect(controlSimulado.filas('respaldos')).toEqual([])
  })
})

describe('listarRespaldos', () => {
  it('del más reciente al más antiguo', async () => {
    controlSimulado.sembrar('respaldos', [
      { id: 'r1', fecha: '2026-12-01T10:00:00Z', nota: null, ruta: 'r1.json', tamano_bytes: 10 },
      { id: 'r2', fecha: '2026-12-05T10:00:00Z', nota: 'x', ruta: 'r2.json', tamano_bytes: null },
    ])
    const lista = await listarRespaldos()
    expect(lista.map((r) => r.id)).toEqual(['r2', 'r1'])
    expect(lista[0]).toEqual({
      id: 'r2',
      fecha: '2026-12-05T10:00:00Z',
      nota: 'x',
      ruta: 'r2.json',
      tamanoBytes: null,
    })
  })

  it('un error se informa en español', async () => {
    controlSimulado.fallar('respaldos', 'select', errorPostgrest('42501'))
    await expect(listarRespaldos()).rejects.toBeInstanceOf(ErrorDeDatos)
  })
})

describe('urlDeRespaldo', () => {
  it('pide una URL firmada con el nombre de descarga', async () => {
    controlSimulado.sembrarArchivos(BUCKET_RESPALDOS, ['r1.json'])
    const url = await urlDeRespaldo({ ruta: 'r1.json', fecha: '2026-12-07T03:05:00Z' })
    expect(url).toContain('respaldos/r1.json')
    expect(url).toContain('download=respaldo-2026-12-06-2205.json')
  })
})

describe('borrarRespaldo', () => {
  beforeEach(() => {
    controlSimulado.sembrar('respaldos', [
      { id: 'r1', fecha: '2026-12-01T10:00:00Z', nota: null, ruta: 'r1.json', tamano_bytes: 10 },
    ])
    controlSimulado.sembrarArchivos(BUCKET_RESPALDOS, ['r1.json'])
  })

  it('borra la fila y el archivo', async () => {
    expect(await borrarRespaldo({ id: 'r1', ruta: 'r1.json' })).toEqual({ archivoSinBorrar: false })
    expect(controlSimulado.filas('respaldos')).toEqual([])
    expect(controlSimulado.archivos(BUCKET_RESPALDOS)).toEqual([])
  })

  it('si el archivo no se pudo borrar, lo avisa (la limpieza lo quita después)', async () => {
    controlSimulado.fallarStorage(BUCKET_RESPALDOS, 'remove', errorStorage(500))
    expect(await borrarRespaldo({ id: 'r1', ruta: 'r1.json' })).toEqual({ archivoSinBorrar: true })
    expect(controlSimulado.filas('respaldos')).toEqual([])
    expect(controlSimulado.archivos(BUCKET_RESPALDOS)).toEqual(['r1.json'])
  })

  it('si la fila ya no existe o no hay permiso, lanza y no toca el archivo', async () => {
    await expect(borrarRespaldo({ id: 'otro', ruta: 'r1.json' })).rejects.toBeInstanceOf(
      ErrorDeDatos,
    )
    expect(controlSimulado.archivos(BUCKET_RESPALDOS)).toEqual(['r1.json'])
  })

  it('un error de la base se informa en español', async () => {
    controlSimulado.fallar('respaldos', 'delete', errorPostgrest('42501'))
    await expect(borrarRespaldo({ id: 'r1', ruta: 'r1.json' })).rejects.toBeInstanceOf(ErrorDeDatos)
  })
})

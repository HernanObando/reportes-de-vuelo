import { ErrorDeDatos } from '@/lib/errores'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { consultarEstadisticas } from './estadisticasService'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const vuelo = (cambios: Record<string, unknown>) => ({
  fecha: '2026-12-04',
  aeronave_id: 'a1',
  piloto_id: 'p1',
  copiloto_id: null,
  tiempo_total_min: 90,
  tiempo_vuelo_min: 80,
  tiempo_visual_min: null,
  tiempo_instrumentos_min: null,
  tipo_vuelo: null,
  combustible_tipo: null,
  combustible_tanqueado: null,
  combustible_tanqueado_unidad: null,
  ...cambios,
})

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.sembrar('aeronaves', [{ id: 'a1', matricula: 'HK900', modelo: 'C208' }])
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 'p1', nombre: 'PRUEBA Piloto', cargo: 'piloto' },
  ])
})

describe('consultarEstadisticas', () => {
  it('trae solo los 12 meses que terminan en el mes elegido y traduce las columnas', async () => {
    controlSimulado.sembrar('vuelos', [
      vuelo({ fecha: '2025-12-31' }), // un día antes de la ventana
      vuelo({ fecha: '2026-01-01' }),
      vuelo({
        fecha: '2026-12-31',
        tipo_vuelo: 'ferry',
        combustible_tipo: 'jet_a1',
        combustible_tanqueado: 100,
        combustible_tanqueado_unidad: 'gal',
      }),
      vuelo({ fecha: '2027-01-01' }), // después del mes
      vuelo({ fecha: '2026-11-10', tipo_vuelo: 'otra_cosa', combustible_tanqueado: 5 }),
    ])
    controlSimulado.sembrar('horas_importadas', [
      { tripulante_id: 'p1', fecha: '2026-12-10', minutos: 60 },
      { tripulante_id: 'p1', fecha: '2026-11-10', minutos: 70 },
    ])
    const datos = await consultarEstadisticas('2026-12')
    expect(datos.vuelos.map((v) => v.fecha)).toEqual(['2026-01-01', '2026-11-10', '2026-12-31'])
    expect(datos.vuelos[2]).toEqual({
      fecha: '2026-12-31',
      aeronaveId: 'a1',
      pilotoId: 'p1',
      copilotoId: null,
      tiempoTotalMin: 90,
      tiempoVueloMin: 80,
      tiempoVisualMin: null,
      tiempoInstrumentosMin: null,
      tipoVuelo: 'Ferry',
      combustible: {
        tipo: 'jet_a1',
        tanqueado: { valor: 100, unidad: 'gal' },
        total: null,
        remanente: null,
      },
    })
    expect(datos.vuelos[0].combustible).toBeNull()
    expect(datos.vuelos[0].tipoVuelo).toBeNull()
    // Un tipo desconocido se muestra tal cual; sin unidad se toman libras.
    expect(datos.vuelos[1].tipoVuelo).toBe('otra_cosa')
    expect(datos.vuelos[1].combustible).toMatchObject({ tipo: null, tanqueado: { unidad: 'lb' } })
    expect(datos.aeronaves).toEqual([{ id: 'a1', matricula: 'HK900', modelo: 'C208' }])
    expect(datos.tripulantes).toEqual([{ id: 'p1', nombre: 'PRUEBA Piloto' }])
    expect(datos.importadas).toEqual([{ tripulanteId: 'p1', fecha: '2026-12-10', minutos: 60 }])
  })

  it('lee más de 1000 vuelos por páginas', async () => {
    controlSimulado.sembrar(
      'vuelos',
      Array.from({ length: 1001 }, (_, i) => vuelo({ id: `v${i}`, fecha: '2026-12-04' })),
    )
    const datos = await consultarEstadisticas('2026-12')
    expect(datos.vuelos).toHaveLength(1001)
  })

  it('si falta el nombre de un tripulante de la vista, queda vacío', async () => {
    controlSimulado.vaciar('tripulantes_directorio')
    controlSimulado.sembrar('tripulantes_directorio', [{ cargo: 'piloto' }])
    const datos = await consultarEstadisticas('2026-12')
    expect(datos.tripulantes[0].nombre).toBe('')
  })

  it.each(['vuelos', 'aeronaves', 'tripulantes_directorio', 'horas_importadas'])(
    'un error al leer %s se informa en español',
    async (tabla) => {
      controlSimulado.fallar(tabla, 'select', errorPostgrest('42501'))
      await expect(consultarEstadisticas('2026-12')).rejects.toBeInstanceOf(ErrorDeDatos)
    },
  )
})

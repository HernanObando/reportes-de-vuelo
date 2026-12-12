import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import type { DatosAeronave } from '../types'
import { useAeronaves, useSituacionesDeMantenimiento } from './useAeronaves'
import { useEliminarAeronave, useGuardarAeronave } from './useMutacionesAeronaves'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

function renderizar<T>(hook: () => T) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
    ),
  })
}

/** HK5094 con 5500 min de vuelo (ámbar), HK4321 al día, HK1111 vencida, HK2222 inactiva. */
function sembrarFlota() {
  controlSimulado.sembrar('aeronaves', [
    {
      id: 'av-5094',
      matricula: 'HK5094',
      modelo: 'King Air B200',
      intervalo_servicio_min: 6000,
      horas_iniciales_min: 75030,
      servicio_base_min: 75030,
      servicio_base_inicial_min: 70000,
      activa: true,
    },
    {
      id: 'av-4321',
      matricula: 'HK4321',
      modelo: 'Cessna 208',
      intervalo_servicio_min: 3000,
      horas_iniciales_min: 12000,
      servicio_base_min: 9300,
      activa: true,
    },
    {
      id: 'av-1111',
      matricula: 'HK1111',
      modelo: null,
      intervalo_servicio_min: 3000,
      horas_iniciales_min: 5000,
      servicio_base_min: 1000,
      activa: true,
    },
    {
      id: 'av-2222',
      matricula: 'HK2222',
      modelo: 'Cessna 208',
      intervalo_servicio_min: 3000,
      horas_iniciales_min: 0,
      servicio_base_min: 0,
      activa: false,
    },
  ])
  controlSimulado.sembrar('aeronaves_minutos_vuelo', [
    { aeronave_id: 'av-5094', minutos_vuelo: 5500 },
  ])
}

const datos = (cambios: Partial<DatosAeronave> = {}): DatosAeronave => ({
  matricula: 'HK-900',
  modelo: 'B200',
  marca: null,
  clase: null,
  tipo: null,
  marcaMotor: null,
  hp: null,
  intervaloServicioMin: 6000,
  horasInicialesMin: 75030,
  servicioBaseMin: 72000,
  activa: true,
  ...cambios,
})

beforeEach(() => controlSimulado.reiniciar())

describe('useAeronaves', () => {
  it('lista la flota por matrícula con los minutos de vuelo de la vista (0 sin vuelos)', async () => {
    sembrarFlota()
    const { result } = renderizar(() => useAeronaves())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((a) => [a.matricula, a.minutosVuelo])).toEqual([
      ['HK1111', 0],
      ['HK2222', 0],
      ['HK4321', 0],
      ['HK5094', 5500],
    ])
    expect(result.current.data?.[3]).toEqual({
      id: 'av-5094',
      matricula: 'HK5094',
      modelo: 'King Air B200',
      marca: null,
      clase: null,
      tipo: null,
      marcaMotor: null,
      hp: null,
      intervaloServicioMin: 6000,
      horasInicialesMin: 75030,
      servicioBaseMin: 75030,
      servicioBaseInicialMin: 70000,
      activa: true,
      minutosVuelo: 5500,
    })
  })

  it('si falla la vista de minutos de vuelo, la consulta falla con el mensaje en español', async () => {
    sembrarFlota()
    controlSimulado.fallar('aeronaves_minutos_vuelo', 'select', errorPostgrest('42501'))
    const { result } = renderizar(() => useAeronaves())
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('No tienes permiso para hacer esta acción.')
  })

  it('situación de mantenimiento con la regla del dominio', async () => {
    sembrarFlota()
    const { result } = renderizar(() => {
      const consulta = useAeronaves()
      return useSituacionesDeMantenimiento(consulta.data ?? [])
    })
    await waitFor(() => expect(result.current.size).toBe(4))
    expect(result.current.get('av-5094')).toMatchObject({
      totalMin: 80530,
      desdeServicioMin: 5500,
      restanteMin: 500,
      estado: 'ambar',
    })
    expect(result.current.get('av-4321')).toMatchObject({ restanteMin: 300, estado: 'verde' })
    expect(result.current.get('av-1111')).toMatchObject({ restanteMin: -1000, estado: 'rojo' })
  })
})

describe('useGuardarAeronave', () => {
  it('crea con la matrícula en mayúsculas y sin espacios; modelo vacío = null', async () => {
    const { result } = renderizar(() => useGuardarAeronave())
    await act(() =>
      result.current.mutateAsync({ datos: datos({ matricula: '  hk-900 ', modelo: '  ' }) }),
    )
    expect(controlSimulado.filas('aeronaves')).toEqual([
      expect.objectContaining({
        matricula: 'HK-900',
        modelo: null,
        intervalo_servicio_min: 6000,
        horas_iniciales_min: 75030,
        servicio_base_min: 72000,
        activa: true,
      }),
    ])
  })

  it.each([
    ['42501', 'Solo el administrador puede agregar aeronaves.'],
    ['23505', 'Ya existe una aeronave con la matrícula HK-900.'],
  ])('crear con error %s → %s', async (codigo, mensaje) => {
    controlSimulado.fallar('aeronaves', 'insert', errorPostgrest(codigo))
    const { result } = renderizar(() => useGuardarAeronave())
    await act(async () => {
      await expect(result.current.mutateAsync({ datos: datos() })).rejects.toThrow(mensaje)
    })
  })

  it('actualiza la aeronave', async () => {
    sembrarFlota()
    const { result } = renderizar(() => useGuardarAeronave())
    await act(() =>
      result.current.mutateAsync({
        id: 'av-4321',
        datos: datos({ matricula: 'HK4321', modelo: 'Cessna 208B', horasInicialesMin: 12030 }),
      }),
    )
    expect(controlSimulado.filas('aeronaves').find((a) => a.id === 'av-4321')).toMatchObject({
      modelo: 'Cessna 208B',
      horas_iniciales_min: 12030,
    })
  })

  it('actualizar sin filas afectadas (RLS o ya no existe) no muestra un guardado falso', async () => {
    const { result } = renderizar(() => useGuardarAeronave())
    await act(async () => {
      await expect(result.current.mutateAsync({ id: 'no-existe', datos: datos() })).rejects.toThrow(
        'No se guardó: la aeronave no existe o no tienes permiso para modificarla.',
      )
    })
  })
})

describe('useEliminarAeronave', () => {
  it('elimina la aeronave y su historial de servicios (cascada)', async () => {
    sembrarFlota()
    controlSimulado.sembrar('servicios_mantenimiento', [
      { aeronave_id: 'av-4321', fecha: '2026-01-10' },
    ])
    const { result } = renderizar(() => useEliminarAeronave())
    await act(() => result.current.mutateAsync('av-4321'))
    expect(controlSimulado.filas('aeronaves').map((a) => a.matricula)).not.toContain('HK4321')
    expect(controlSimulado.filas('servicios_mantenimiento')).toEqual([])
  })

  it('con vuelos (23503) explica que se desactive', async () => {
    sembrarFlota()
    controlSimulado.fallar('aeronaves', 'delete', errorPostgrest('23503'))
    const { result } = renderizar(() => useEliminarAeronave())
    await act(async () => {
      await expect(result.current.mutateAsync('av-4321')).rejects.toThrow(
        'No se puede eliminar: la aeronave tiene vuelos registrados. Desmarca «Activa» para dejar de usarla.',
      )
    })
  })

  it('sin filas afectadas (director: RLS) avisa que no se eliminó', async () => {
    const { result } = renderizar(() => useEliminarAeronave())
    await act(async () => {
      await expect(result.current.mutateAsync('no-existe')).rejects.toThrow(
        'No se eliminó: la aeronave no existe o no tienes permiso para eliminarla.',
      )
    })
  })
})

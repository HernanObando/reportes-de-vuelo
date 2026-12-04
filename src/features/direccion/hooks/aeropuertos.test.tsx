import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { controlSimulado, errorPostgrest, supabaseSimulado } from '@/test/supabaseSimulado'
import type { Aeropuerto } from '../types'
import {
  useAeropuertos,
  useCambiarActivoAeropuerto,
  useEliminarAeropuerto,
  useGuardarAeropuerto,
} from './useAeropuertos'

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

const SKBO: Aeropuerto = {
  id: 'ap-skbo',
  codigoOaci: 'SKBO',
  descripcion: 'El Dorado, Bogotá',
  activo: true,
}

function sembrarAeropuertos() {
  controlSimulado.sembrar('aeropuertos', [
    {
      id: 'ap-skrg',
      codigo_oaci: 'SKRG',
      descripcion: 'José María Córdova, Rionegro',
      activo: true,
    },
    { id: 'ap-skbo', codigo_oaci: 'SKBO', descripcion: 'El Dorado, Bogotá', activo: true },
    { id: 'ap-skcl', codigo_oaci: 'SKCL', descripcion: 'Alfonso Bonilla, Cali', activo: false },
  ])
}

/** Un vuelo SKRG → SKCL (los vuelos guardan el código como texto). */
function sembrarVuelo() {
  controlSimulado.sembrar('vuelos', [{ id: 'v-1', origen: 'SKRG', destino: 'SKCL' }])
}

beforeEach(() => controlSimulado.reiniciar())

describe('useAeropuertos', () => {
  it('lista los aeropuertos por código', async () => {
    sembrarAeropuertos()
    const { result } = renderizar(() => useAeropuertos())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([
      SKBO,
      { id: 'ap-skcl', codigoOaci: 'SKCL', descripcion: 'Alfonso Bonilla, Cali', activo: false },
      {
        id: 'ap-skrg',
        codigoOaci: 'SKRG',
        descripcion: 'José María Córdova, Rionegro',
        activo: true,
      },
    ])
  })
})

describe('useGuardarAeropuerto', () => {
  it('crea con el código en mayúsculas', async () => {
    const { result } = renderizar(() => useGuardarAeropuerto())
    await act(() =>
      result.current.mutateAsync({
        datos: { codigoOaci: ' skmd ', descripcion: ' Olaya Herrera, Medellín ', activo: true },
      }),
    )
    expect(controlSimulado.filas('aeropuertos')).toEqual([
      expect.objectContaining({
        codigo_oaci: 'SKMD',
        descripcion: 'Olaya Herrera, Medellín',
        activo: true,
      }),
    ])
  })

  it.each([
    ['23505', 'Ya existe un aeropuerto con el código SKBO.'],
    ['42501', 'Solo Dirección puede modificar la lista de aeropuertos.'],
  ])('crear con error %s → %s', async (codigo, mensaje) => {
    controlSimulado.fallar('aeropuertos', 'insert', errorPostgrest(codigo))
    const { result } = renderizar(() => useGuardarAeropuerto())
    await act(async () => {
      await expect(
        result.current.mutateAsync({
          datos: { codigoOaci: 'skbo', descripcion: 'El Dorado', activo: true },
        }),
      ).rejects.toThrow(mensaje)
    })
  })

  it('con vuelos se puede cambiar la descripción, pero no el código', async () => {
    sembrarAeropuertos()
    sembrarVuelo()
    const rionegro: Aeropuerto = {
      id: 'ap-skrg',
      codigoOaci: 'SKRG',
      descripcion: 'José María Córdova, Rionegro',
      activo: true,
    }
    const { result } = renderizar(() => useGuardarAeropuerto())
    await act(() =>
      result.current.mutateAsync({
        aeropuerto: rionegro,
        datos: { codigoOaci: 'skrg', descripcion: 'JMC, Rionegro', activo: true },
      }),
    )
    expect(controlSimulado.filas('aeropuertos').find((a) => a.id === 'ap-skrg')).toMatchObject({
      codigo_oaci: 'SKRG',
      descripcion: 'JMC, Rionegro',
    })

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          aeropuerto: rionegro,
          datos: { codigoOaci: 'SKRN', descripcion: 'JMC, Rionegro', activo: true },
        }),
      ).rejects.toThrow('No se puede cambiar el código: hay vuelos con SKRG como origen o destino.')
    })
    expect(controlSimulado.filas('aeropuertos').find((a) => a.id === 'ap-skrg')).toMatchObject({
      codigo_oaci: 'SKRG',
    })
  })

  it('sin vuelos se puede cambiar el código', async () => {
    sembrarAeropuertos()
    const { result } = renderizar(() => useGuardarAeropuerto())
    await act(() =>
      result.current.mutateAsync({
        aeropuerto: SKBO,
        datos: { codigoOaci: 'SKBX', descripcion: 'El Dorado, Bogotá', activo: true },
      }),
    )
    expect(controlSimulado.filas('aeropuertos').find((a) => a.id === 'ap-skbo')).toMatchObject({
      codigo_oaci: 'SKBX',
    })
  })

  it('actualizar sin filas afectadas (RLS) avisa que no se guardó', async () => {
    const { result } = renderizar(() => useGuardarAeropuerto())
    await act(async () => {
      await expect(
        result.current.mutateAsync({
          aeropuerto: SKBO,
          datos: { codigoOaci: 'SKBO', descripcion: 'El Dorado', activo: true },
        }),
      ).rejects.toThrow(
        'No se guardó: el aeropuerto no existe o no tienes permiso para modificarlo.',
      )
    })
  })
})

describe('useCambiarActivoAeropuerto', () => {
  it('desactiva y vuelve a activar', async () => {
    sembrarAeropuertos()
    const { result } = renderizar(() => useCambiarActivoAeropuerto())
    await act(() => result.current.mutateAsync({ id: 'ap-skbo', activo: false }))
    expect(controlSimulado.filas('aeropuertos').find((a) => a.id === 'ap-skbo')?.activo).toBe(false)
    await act(() => result.current.mutateAsync({ id: 'ap-skbo', activo: true }))
    expect(controlSimulado.filas('aeropuertos').find((a) => a.id === 'ap-skbo')?.activo).toBe(true)
  })

  it('sin filas afectadas avisa que no se guardó', async () => {
    const { result } = renderizar(() => useCambiarActivoAeropuerto())
    await act(async () => {
      await expect(result.current.mutateAsync({ id: 'no-existe', activo: false })).rejects.toThrow(
        'No se guardó: el aeropuerto no existe o no tienes permiso para modificarlo.',
      )
    })
  })
})

describe('useEliminarAeropuerto', () => {
  it('elimina si ningún vuelo lo usa (busca un vuelo como origen y como destino)', async () => {
    sembrarAeropuertos()
    sembrarVuelo()
    const { result } = renderizar(() => useEliminarAeropuerto())
    await act(() => result.current.mutateAsync(SKBO))
    expect(controlSimulado.filas('aeropuertos').map((a) => a.codigo_oaci)).toEqual(['SKRG', 'SKCL'])
    expect(supabaseSimulado.from).toHaveBeenCalledWith('vuelos')
  })

  it.each([
    ['origen', 'SKRG'],
    ['destino', 'SKCL'],
  ])('no elimina si un vuelo lo usa como %s', async (_, codigo) => {
    sembrarAeropuertos()
    sembrarVuelo()
    const { result } = renderizar(() => useEliminarAeropuerto())
    const aeropuerto = {
      id: `ap-${codigo.toLowerCase()}`,
      codigoOaci: codigo,
      descripcion: '',
      activo: true,
    }
    await act(async () => {
      await expect(result.current.mutateAsync(aeropuerto)).rejects.toThrow(
        `No se puede eliminar ${codigo}: hay vuelos que lo usan como origen o destino. Desactívalo para que no se sugiera más.`,
      )
    })
    expect(controlSimulado.filas('aeropuertos')).toHaveLength(3)
  })

  it('si no se puede consultar los vuelos, no elimina', async () => {
    sembrarAeropuertos()
    controlSimulado.fallar('vuelos', 'select', errorPostgrest('42501'))
    const { result } = renderizar(() => useEliminarAeropuerto())
    await act(async () => {
      await expect(result.current.mutateAsync(SKBO)).rejects.toThrow(
        'No tienes permiso para hacer esta acción.',
      )
    })
    expect(controlSimulado.filas('aeropuertos')).toHaveLength(3)
  })

  it('sin filas afectadas (RLS) avisa que no se eliminó', async () => {
    const { result } = renderizar(() => useEliminarAeropuerto())
    await act(async () => {
      await expect(result.current.mutateAsync(SKBO)).rejects.toThrow(
        'No se eliminó: el aeropuerto no existe o no tienes permiso para eliminarlo.',
      )
    })
  })
})

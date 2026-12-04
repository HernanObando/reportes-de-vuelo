import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CLAVE_VUELOS } from '@/features/vuelos'
import {
  controlSimulado,
  errorPostgrest,
  supabaseSimulado,
  type FilaSimulada,
} from '@/test/supabaseSimulado'
import { consultarDatosDeHoras } from '../services/horasService'
import { TAMANO_PAGINA_API } from '../types'
import { useDatosDeHoras } from './useDatosDeHoras'
import { useTripulantesDeHoras } from './useTripulantesDeHoras'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const vuelo = (n: number, fecha: string, piloto = 't-ana'): FilaSimulada => ({
  id: `v-${String(n).padStart(5, '0')}`,
  fecha,
  piloto_id: piloto,
  copiloto_id: null,
  aeronave_id: 'av-900',
  tiempo_total_min: 60,
  tiempo_vuelo_min: 50,
})

beforeEach(() => {
  controlSimulado.reiniciar()
  vi.restoreAllMocks()
})

describe('consultarDatosDeHoras (service)', () => {
  it('trae solo la ventana pedida y la convierte a la forma de src/domain', async () => {
    controlSimulado.sembrar('vuelos', [
      { ...vuelo(1, '2025-12-31'), copiloto_id: 't-beto' },
      vuelo(2, '2026-01-01'),
      vuelo(3, '2026-12-31'),
      vuelo(4, '2027-01-01'),
    ])
    controlSimulado.sembrar('horas_importadas', [
      { id: 'h-1', tripulante_id: 't-ana', fecha: '2026-02-10', minutos: 300 },
      { id: 'h-2', tripulante_id: 't-ana', fecha: '2025-02-10', minutos: 100 },
    ])
    const datos = await consultarDatosDeHoras('2026-01-01', '2026-12-31')
    expect(datos.vuelos).toEqual([
      {
        fecha: '2026-01-01',
        pilotoId: 't-ana',
        copilotoId: null,
        aeronaveId: 'av-900',
        tiempoTotalMin: 60,
        tiempoVueloMin: 50,
      },
      expect.objectContaining({ fecha: '2026-12-31' }),
    ])
    expect(datos.importadas).toEqual([{ tripulanteId: 't-ana', fecha: '2026-02-10', minutos: 300 }])
  })

  it('pide varias páginas cuando hay más de 1000 filas (la API no da más por consulta)', async () => {
    const total = TAMANO_PAGINA_API * 2 + 100
    controlSimulado.sembrar(
      'vuelos',
      Array.from({ length: total }, (_, i) =>
        vuelo(i, `2026-05-${String((i % 28) + 1).padStart(2, '0')}`),
      ),
    )
    controlSimulado.sembrar(
      'horas_importadas',
      Array.from({ length: TAMANO_PAGINA_API }, (_, i) => ({
        id: `h-${String(i).padStart(5, '0')}`,
        tripulante_id: 't-ana',
        fecha: '2026-02-10',
        minutos: 1,
      })),
    )
    const datos = await consultarDatosDeHoras('2026-01-01', '2026-12-31')
    expect(datos.vuelos).toHaveLength(total)
    expect(new Set(datos.vuelos.map((v) => v.fecha + v.tiempoTotalMin)).size).toBeLessThan(total)
    // Exactamente una página llena: pide la siguiente (vacía) y termina.
    expect(datos.importadas).toHaveLength(TAMANO_PAGINA_API)
  })

  it('un error de la base se convierte en ErrorDeDatos', async () => {
    controlSimulado.fallar(
      'horas_importadas',
      'select',
      errorPostgrest('08006', 'connection failure'),
    )
    await expect(consultarDatosDeHoras('2026-01-01', '2026-12-31')).rejects.toHaveProperty('motivo')
  })
})

function envolver() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
  )
  return { cliente, wrapper }
}

describe('useDatosDeHoras', () => {
  const consultasDeVuelos = (espia: { mock: { calls: unknown[][] } }) =>
    espia.mock.calls.filter(([tabla]) => tabla === 'vuelos').length

  it('cambiar el día dentro de la misma ventana no vuelve a consultar; otro año sí', async () => {
    controlSimulado.sembrar('vuelos', [vuelo(1, '2026-05-02')])
    const espia = vi.spyOn(supabaseSimulado, 'from')
    espia.mockClear()
    const { wrapper } = envolver()
    const { result, rerender } = renderHook(({ ref }) => useDatosDeHoras(ref), {
      wrapper,
      initialProps: { ref: '2026-05-20' as string | null },
    })
    await waitFor(() => expect(result.current.data?.vuelos).toHaveLength(1))
    expect(consultasDeVuelos(espia)).toBe(1)

    rerender({ ref: '2026-06-03' })
    await waitFor(() => expect(result.current.data?.vuelos).toHaveLength(1))
    expect(consultasDeVuelos(espia)).toBe(1)

    rerender({ ref: '2027-06-03' })
    await waitFor(() => expect(result.current.data?.vuelos).toHaveLength(0))
    expect(consultasDeVuelos(espia)).toBe(2)
  })

  it('sin fecha válida no consulta nada', async () => {
    const espia = vi.spyOn(supabaseSimulado, 'from')
    espia.mockClear()
    const { wrapper } = envolver()
    const { result } = renderHook(() => useDatosDeHoras(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(consultasDeVuelos(espia)).toBe(0)
  })

  it('registrar o editar un vuelo (invalida la clave de vuelos) refresca las horas', async () => {
    controlSimulado.sembrar('vuelos', [vuelo(1, '2026-05-02')])
    const { cliente, wrapper } = envolver()
    const { result } = renderHook(() => useDatosDeHoras('2026-05-20'), { wrapper })
    await waitFor(() => expect(result.current.data?.vuelos).toHaveLength(1))

    controlSimulado.sembrar('vuelos', [vuelo(2, '2026-05-03')])
    await cliente.invalidateQueries({ queryKey: CLAVE_VUELOS })
    await waitFor(() => expect(result.current.data?.vuelos).toHaveLength(2))
  })
})

describe('useTripulantesDeHoras', () => {
  it('solo pilotos y copilotos activos', async () => {
    controlSimulado.sembrar('tripulantes_directorio', [
      { id: 't-1', nombre: 'Ana', cargo: 'piloto', activo: true },
      { id: 't-2', nombre: 'Beto', cargo: 'copiloto', activo: true },
      { id: 't-3', nombre: 'Carlos', cargo: 'operador', activo: true },
      { id: 't-4', nombre: 'Diana', cargo: 'despachador', activo: true },
      { id: 't-5', nombre: 'Elena', cargo: 'piloto', activo: false },
    ])
    const { wrapper } = envolver()
    const { result } = renderHook(() => useTripulantesDeHoras(), { wrapper })
    await waitFor(() => expect(result.current.lista).toBeDefined())
    expect(result.current.lista).toEqual([
      { id: 't-1', nombre: 'Ana' },
      { id: 't-2', nombre: 'Beto' },
    ])
  })
})

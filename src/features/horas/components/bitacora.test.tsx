import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import type { Bitacora, PeriodoDeBitacora } from '@/domain/bitacora'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import {
  controlSimulado,
  errorPostgrest,
  type FilaSimulada,
  type RolPrueba,
} from '@/test/supabaseSimulado'
import { HorasPage } from './HorasPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const simulado = vi.hoisted(() => ({
  generarLibroBitacora: vi.fn(async () => ({ datos: new Uint8Array([1, 2, 3]), avisos: [] })),
  descargarArchivo: vi.fn(),
}))
vi.mock('@/lib/excel', () => ({ generarLibroBitacora: simulado.generarLibroBitacora }))
vi.mock('@/shared/utils/descargas', async (original) => ({
  ...(await original<typeof import('@/shared/utils/descargas')>()),
  descargarArchivo: simulado.descargarArchivo,
}))

function vuelo(id: string, fecha: string, extra: FilaSimulada = {}): FilaSimulada {
  return {
    id,
    fecha,
    piloto_id: 't-ana',
    copiloto_id: null,
    aeronave_id: 'av-900',
    origen: 'SKGY',
    destino: 'SKPE',
    hora_encendido: '08:00:00',
    hora_despegue: '08:10:00',
    hora_aterrizaje: '09:10:00',
    tiempo_total_min: 80,
    tiempo_vuelo_min: 60,
    tiempo_visual_min: 60,
    tiempo_instrumentos_min: 0,
    ...extra,
  }
}

const VUELOS: FilaSimulada[] = [
  // En la fecha de corte (25 de noviembre): no se suma, ya está en las horas previas.
  vuelo('v-0', '2026-11-25'),
  // Después del corte y antes del periodo: va al TOTAL ANTERIOR.
  vuelo('v-1', '2026-11-28'),
  // Diciembre 10: ida y vuelta (etapas encadenadas); la vuelta despega 17:30 y aterriza 18:40.
  vuelo('v-2', '2026-12-10'),
  vuelo('v-3', '2026-12-10', {
    origen: 'SKPE',
    destino: 'SKGY',
    hora_encendido: '17:20:00',
    hora_despegue: '17:30:00',
    hora_aterrizaje: '18:40:00',
    tiempo_visual_min: 70,
  }),
  // Importado sin despegue ni aterrizaje, en el Caravan (sin marca), como copiloto.
  vuelo('v-4', '2026-12-12', {
    piloto_id: 't-beto',
    copiloto_id: 't-ana',
    aeronave_id: 'av-901',
    hora_despegue: null,
    hora_aterrizaje: null,
  }),
  // Prueba Piloto en diciembre.
  vuelo('v-5', '2026-12-15', { piloto_id: 't-piloto' }),
]

function sembrar() {
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-piloto', nombre: 'Prueba Piloto', cargo: 'piloto', activo: true },
    { id: 't-ana', nombre: 'Ana Rojas', cargo: 'piloto', activo: true },
    { id: 't-beto', nombre: 'Beto Díaz', cargo: 'copiloto', activo: true },
  ])
  const aeronave = (id: string, matricula: string, extra: FilaSimulada) => ({
    id,
    matricula,
    modelo: null,
    intervalo_servicio_min: 6000,
    horas_iniciales_min: 0,
    servicio_base_min: 0,
    activa: true,
    ...extra,
  })
  controlSimulado.sembrar('aeronaves', [
    aeronave('av-900', 'HK900', { marca: 'Piper', clase: 'Bimo', tipo: 'PA31', hp: 350 }),
    aeronave('av-901', 'HK901', { marca: null, clase: 'Mono', tipo: 'C208' }),
  ])
  controlSimulado.sembrar('vuelos', VUELOS)
  controlSimulado.sembrar('horas_previas_tripulante', [
    {
      id: 'hp-1',
      tripulante_id: 't-ana',
      fecha_corte: '2026-11-25',
      ...Object.fromEntries(
        [
          'copiloto_dia_min',
          'copiloto_noche_min',
          'copiloto_instrumentos_min',
          'autonomo_noche_min',
          'autonomo_instrumentos_min',
          'simulador_min',
          'escuela_doble_comando_min',
          'escuela_solo_min',
          'escuela_noche_min',
          'escuela_instrumentos_sim_min',
        ].map((c) => [c, 0]),
      ),
      autonomo_dia_min: 6000,
      tiempo_total_min: 75_000,
    },
  ])
}

function renderizar(ruta: string, rol: RolPrueba = 'director') {
  sembrar()
  controlSimulado.conSesion(rol)
  const router = createMemoryRouter(
    [{ path: '/', element: <Outlet />, children: [{ path: 'horas', element: <HorasPage /> }] }],
    { initialEntries: [ruta] },
  )
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <RouterProvider router={router} />
        </ProveedorSesion>
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
}

async function elegirDiciembre() {
  fireEvent.change(await screen.findByLabelText('Mes de la bitácora'), {
    target: { value: '2026-12' },
  })
  return screen.findByRole('region', { name: /^Bitácora de .*, diciembre de 2026$/ })
}

const filas = (region: HTMLElement) => within(region).getAllByRole('row').slice(1)
const textos = (fila: HTMLElement) =>
  within(fila)
    .getAllByRole('cell')
    .map((c) => c.textContent)

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.generarLibroBitacora.mockClear()
  simulado.descargarArchivo.mockClear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })),
  )
})

afterEach(() => vi.unstubAllGlobals())

describe('Horas: bitácora del piloto', () => {
  it('el director ve un renglón por fecha y aeronave, con etapas, día, noche e instrumentos', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    const tabla = await elegirDiciembre()
    const [dia10, dia12] = filas(tabla).map(textos)
    expect(dia10.slice(0, 3)).toEqual(['10/12/2026', 'HK900 · PA31', 'SKGY - SKPE - SKGY'])
    // Copiloto vacío; autónomo: 60 + 30 de día, 40 de noche; tiempo total 160.
    expect(dia10.slice(3)).toEqual(['', '', '', '01:30', '00:40', '', '02:40'])
    // Como copiloto y sin horas de despegue: sin noche.
    expect(dia12.slice(0, 3)).toEqual(['12/12/2026', 'HK901 · C208', 'SKGY - SKPE'])
    expect(dia12.slice(3)).toEqual(['01:00', '', '', '', '', '', '01:20'])
  })

  it('TOTAL ANTERIOR suma las horas previas y los vuelos después del corte', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    await elegirDiciembre()
    const totales = screen.getByRole('region', { name: 'Totales de la bitácora' })
    const tiempoTotal = within(totales).getByRole('row', { name: /^Tiempo total/ })
    // Total 160 + 80; anterior 75 000 (previas) + 80 (28 de noviembre); gran total.
    expect(textos(tiempoTotal)).toEqual(['04:00', '1251:20', '1255:20'])
  })

  it('avisa los vuelos por verificar (enlace al historial) y las aeronaves sin marca', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    await elegirDiciembre()
    const aviso = screen.getByRole('alert')
    expect(aviso).toHaveTextContent('Vuelos por verificar (1)')
    expect(
      within(aviso).getByRole('link', { name: '12/12/2026 · HK901 · SKGY - SKPE' }),
    ).toHaveAttribute('href', '/historial/v-4')
    expect(screen.getByText(/Aeronaves sin marca, clase o tipo: HK901/)).toBeInTheDocument()
  })

  it('«Bitácora (Excel)» genera el libro con la plantilla y lo descarga', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    await elegirDiciembre()
    fireEvent.click(screen.getByRole('button', { name: 'Bitácora (Excel)' }))
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled())
    const [, datos] = simulado.generarLibroBitacora.mock.calls[0] as unknown as [
      ArrayBuffer,
      { piloto: string; periodo: PeriodoDeBitacora; bitacora: Bitacora },
    ]
    expect(datos.piloto).toBe('Ana Rojas')
    expect(datos.periodo).toEqual({ tipo: 'mes', anioMes: '2026-12' })
    expect(datos.bitacora.renglones).toHaveLength(2)
    expect(simulado.descargarArchivo).toHaveBeenCalledWith(
      'BITACORA_HORAS_Ana_Rojas_2026-12.xlsx',
      expect.any(Uint8Array),
      expect.stringContaining('spreadsheetml'),
    )
  })

  it('si no se puede generar el Excel lo dice', async () => {
    simulado.generarLibroBitacora.mockRejectedValueOnce(new Error('plantilla dañada'))
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    await elegirDiciembre()
    fireEvent.click(screen.getByRole('button', { name: 'Bitácora (Excel)' }))
    expect(await screen.findByText(/No se pudo generar la bitácora/)).toBeInTheDocument()
    expect(simulado.descargarArchivo).not.toHaveBeenCalled()
  })

  it('con un rango de fechas al revés avisa y no deja descargar', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    await elegirDiciembre()
    fireEvent.change(screen.getByLabelText('Periodo de la bitácora'), {
      target: { value: 'rango' },
    })
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-15' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-01' } })
    expect(
      await screen.findByText('La fecha «Desde» no puede ser posterior a «Hasta».'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bitácora (Excel)' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-11' } })
    const tabla = await screen.findByRole('region', {
      name: 'Bitácora de Ana Rojas, 10/12/2026 a 11/12/2026',
    })
    expect(filas(tabla)).toHaveLength(1)
  })

  it('si fallan las horas previas muestra el error', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    controlSimulado.fallar('horas_previas_tripulante', 'select', errorPostgrest('42501'))
    expect(await screen.findByText('No tienes permiso para hacer esta acción.')).toBeInTheDocument()
  })

  it('el piloto ve solo su bitácora, sin elegir tripulante, y sin vuelos lo dice', async () => {
    renderizar('/horas?fecha=2026-12-20', 'piloto')
    const tabla = await elegirDiciembre()
    expect(tabla).toHaveAccessibleName('Bitácora de Prueba Piloto, diciembre de 2026')
    expect(screen.queryByLabelText('Tripulante')).not.toBeInTheDocument()
    expect(filas(tabla).map(textos)[0].slice(0, 3)).toEqual([
      '15/12/2026',
      'HK900 · PA31',
      'SKGY - SKPE',
    ])
    fireEvent.change(screen.getByLabelText('Mes de la bitácora'), { target: { value: '2026-10' } })
    expect(await screen.findByText('Sin vuelos en el periodo.')).toBeInTheDocument()
  })
})

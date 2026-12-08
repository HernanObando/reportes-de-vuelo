import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { TablaDeDatos } from '@/domain/exportacion'
import { fechaEnBogota } from '@/domain/tiempos'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { HistorialPage } from './HistorialPage'
import { MisVuelosPage } from './MisVuelosPage'

const simulado = vi.hoisted(() => ({
  descargarArchivo: vi.fn(),
  generarLibroDeTablas: vi.fn<(tablas: unknown) => Promise<Uint8Array>>(
    async () => new Uint8Array([1]),
  ),
}))

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))
vi.mock('@/lib/excel', () => ({ generarLibroDeTablas: simulado.generarLibroDeTablas }))
vi.mock('@/shared/utils/descargas', () => ({
  descargarArchivo: simulado.descargarArchivo,
  TIPO_XLSX: 'xlsx',
}))

const mes = fechaEnBogota(new Date()).slice(0, 7)

const vuelo = (id: string, aeronave: string, fecha: string) => ({
  id,
  fecha,
  aeronave_id: aeronave,
  piloto_id: 't-ana',
  copiloto_id: null,
  origen: 'SKAR',
  destino: 'SKBO',
  hora_encendido: '08:00:00',
  hora_apagado: '09:30:00',
  hora_despegue: '08:05:00',
  hora_aterrizaje: '09:25:00',
  tiempo_total_min: 90,
  tiempo_vuelo_min: 80,
  tipo_vuelo: 'ferry',
  combustible_tipo: null,
  combustible_tanqueado: null,
  combustible_total: null,
  combustible_remanente: null,
})

const aeronave = (id: string, matricula: string) => ({
  id,
  matricula,
  modelo: null,
  intervalo_servicio_min: 6000,
  horas_iniciales_min: 0,
  servicio_base_min: 0,
  activa: true,
})

function renderizar(pagina: React.ReactNode, rol: RolPrueba = 'director') {
  controlSimulado.conSesion(rol)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <MemoryRouter>{pagina}</MemoryRouter>
        </ProveedorSesion>
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.descargarArchivo.mockClear()
  simulado.generarLibroDeTablas.mockClear()
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-ana', nombre: 'Ana Rojas', cargo: 'piloto', activo: true },
  ])
  controlSimulado.sembrar('aeronaves', [aeronave('av-900', 'HK900'), aeronave('av-901', 'HK901')])
  controlSimulado.sembrar('vuelos', [
    vuelo('v-1', 'av-900', `${mes}-02`),
    vuelo('v-2', 'av-901', `${mes}-03`),
    vuelo('v-3', 'av-900', '2020-01-15'),
  ])
})

const tablaGenerada = () => (simulado.generarLibroDeTablas.mock.calls[0][0] as TablaDeDatos[])[0]

it('exporta solo los vuelos que cumplen los filtros elegidos', async () => {
  renderizar(<HistorialPage />)
  const boton = await screen.findByRole('button', { name: 'Exportar a Excel' })
  fireEvent.change(screen.getByLabelText('Aeronave'), { target: { value: 'av-900' } })
  fireEvent.click(boton)
  await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled())
  const tabla = tablaGenerada()
  expect(tabla.filas).toHaveLength(1)
  expect(tabla.filas[0].slice(0, 4)).toEqual([`${mes}-02`, null, 'HK900', 'Ana Rojas'])
  expect(tabla.filas[0][tabla.columnas.indexOf('Encendido')]).toBe('08:00')
  expect(tabla.filas[0][tabla.columnas.indexOf('Tiempo total')]).toEqual({ duracionMin: 90 })
  expect(simulado.descargarArchivo).toHaveBeenCalledWith(
    `historial-de-vuelos-${mes}.xlsx`,
    expect.any(Uint8Array),
    'xlsx',
  )
})

it('lee todas las páginas: no se queda en las primeras 1000 filas', async () => {
  controlSimulado.sembrar(
    'vuelos',
    Array.from({ length: 1005 }, (_, i) => vuelo(`v-${i}`, 'av-900', `${mes}-02`)),
  )
  renderizar(<HistorialPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Exportar a Excel' }))
  await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled())
  // sembrar agrega: las 1005 de aquí más las 2 del mes del beforeEach.
  expect(tablaGenerada().filas).toHaveLength(1007)
})

it('si falla la lectura muestra el error y no descarga', async () => {
  renderizar(<HistorialPage />)
  const boton = await screen.findByRole('button', { name: 'Exportar a Excel' })
  controlSimulado.fallar('vuelos', 'select', errorPostgrest('42501'))
  fireEvent.click(boton)
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(simulado.descargarArchivo).not.toHaveBeenCalled()
})

// Que el piloto solo lea sus vuelos lo garantiza la RLS (el simulador no la aplica): lo comprueba
// la E2E contra la base real.
it('el piloto exporta desde «Mis vuelos» con sus filtros', async () => {
  renderizar(<MisVuelosPage />, 'piloto')
  const boton = await screen.findByRole('button', { name: 'Exportar a Excel' })
  fireEvent.change(screen.getByLabelText('Aeronave'), { target: { value: 'av-901' } })
  fireEvent.click(boton)
  await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled())
  expect(tablaGenerada().filas).toHaveLength(1)
  expect(simulado.descargarArchivo).toHaveBeenCalledWith(
    `mis-vuelos-${mes}.xlsx`,
    expect.any(Uint8Array),
    'xlsx',
  )
})

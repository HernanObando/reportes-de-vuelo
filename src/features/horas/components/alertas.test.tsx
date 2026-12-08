import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AlertasDeHoras } from './AlertasDeHoras'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { fechaEnBogota } from '@/domain/tiempos'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const HOY = fechaEnBogota(new Date())

function renderizar() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <AlertasDeHoras />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const vuelo = (id: string, piloto: string, minutos: number) => ({
  id,
  fecha: HOY,
  piloto_id: piloto,
  copiloto_id: null,
  aeronave_id: 'av-1',
  tiempo_total_min: minutos,
  tiempo_vuelo_min: minutos,
})

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.conSesion('director')
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-ana', nombre: 'Ana Rojas', cargo: 'piloto', activo: true },
    { id: 't-beto', nombre: 'Beto Díaz', cargo: 'copiloto', activo: true },
    { id: 't-viejo', nombre: 'Víctor Retirado', cargo: 'piloto', activo: false },
  ])
  controlSimulado.sembrar('horas_importadas', [])
})

it('lista a quien está en rojo o ámbar, con sus límites y el enlace a su panel', async () => {
  controlSimulado.sembrar('vuelos', [
    vuelo('v1', 't-beto', 300),
    vuelo('v2', 't-ana', 600),
    vuelo('v3', 't-viejo', 600),
  ])
  renderizar()
  const filas = await screen.findAllByRole('listitem')
  expect(filas).toHaveLength(2)
  expect(filas[0]).toHaveTextContent('Rojo')
  expect(filas[0]).toHaveTextContent('Día: 10:00 de 09:00 h')
  expect(within(filas[0]).getByRole('link', { name: 'Ana Rojas' })).toHaveAttribute(
    'href',
    `/horas?tripulante=t-ana&fecha=${HOY}`,
  )
  expect(filas[1]).toHaveTextContent('Ámbar')
  expect(screen.queryByText('Víctor Retirado')).not.toBeInTheDocument()
})

it('sin alertas lo dice', async () => {
  controlSimulado.sembrar('vuelos', [])
  renderizar()
  expect(await screen.findByText(/Sin alertas/)).toBeInTheDocument()
})

it('si la base falla muestra el error con «Reintentar»', async () => {
  controlSimulado.fallar('vuelos', 'select', errorPostgrest('42501'))
  renderizar()
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled()
})

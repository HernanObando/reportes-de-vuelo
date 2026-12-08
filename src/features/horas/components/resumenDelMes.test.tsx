import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ResumenDelMes } from './ResumenDelMes'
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
        <ResumenDelMes />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const valor = (titulo: string) => screen.getByText(titulo).nextElementSibling

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.conSesion('director')
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-ana', nombre: 'Ana Rojas', cargo: 'piloto', activo: true },
  ])
  controlSimulado.sembrar('horas_importadas', [])
  controlSimulado.sembrar('aeronaves', [])
  controlSimulado.sembrar('vuelos', [
    {
      id: 'v1',
      fecha: HOY,
      piloto_id: 't-ana',
      copiloto_id: null,
      aeronave_id: 'av-1',
      tiempo_total_min: 600,
      tiempo_vuelo_min: 480,
    },
    {
      id: 'v2',
      fecha: '2024-03-05',
      piloto_id: 't-ana',
      copiloto_id: null,
      aeronave_id: 'av-1',
      tiempo_total_min: 90,
      tiempo_vuelo_min: 60,
    },
  ])
})

it('muestra los indicadores del mes en curso con sus enlaces', async () => {
  renderizar()
  expect(await screen.findByText('10:00')).toBeInTheDocument()
  expect(valor('Vuelos')).toHaveTextContent('1')
  expect(valor('Tiempo de vuelo')).toHaveTextContent('08:00')
  expect(valor('Tripulantes en ámbar / rojo')).toHaveTextContent('0 / 1')
  expect(valor('Aeronaves: servicio próximo / vencido')).toHaveTextContent('0 / 0')
  expect(screen.getByRole('link', { name: '0 / 1' })).toHaveAttribute(
    'href',
    `/direccion/horas?fecha=${HOY}`,
  )
})

it('al elegir otro mes recalcula', async () => {
  renderizar()
  await screen.findByText('10:00')
  const campo = screen.getByLabelText('Mes de los indicadores')
  fireEvent.change(campo, { target: { value: '' } })
  expect(screen.getByText('Elige un mes.')).toBeInTheDocument()
  fireEvent.change(campo, { target: { value: '2024-03' } })
  expect(await screen.findByText('01:30')).toBeInTheDocument()
  expect(valor('Tripulantes en ámbar / rojo')).toHaveTextContent('0 / 0')
})

it('si la base falla muestra el error con «Reintentar»', async () => {
  controlSimulado.fallar('vuelos', 'select', errorPostgrest('42501'))
  renderizar()
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled()
})

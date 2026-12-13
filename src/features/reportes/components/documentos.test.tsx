import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { DocumentosPage } from './DocumentosPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

function renderizar() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <DocumentosPage />
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
}

const adjunto = (id: string, nombre: string, dueno: Record<string, string>) => ({
  id,
  vuelo_id: null,
  servicio_id: null,
  certificado_id: null,
  sesion_simulador_id: null,
  bucket: 'vuelos-adjuntos',
  ruta: `x/${id}`,
  nombre_archivo: nombre,
  tamano_bytes: 100,
  ...dueno,
})

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.conSesion('director')
  controlSimulado.sembrar('aeronaves', [
    { id: 'av-900', matricula: 'HK900' },
    { id: 'av-901', matricula: 'HK901' },
  ])
  controlSimulado.sembrar('tripulantes_directorio', [{ id: 't-ana', nombre: 'Ana Rojas' }])
  controlSimulado.sembrar('vuelos', [
    {
      id: 'v1',
      fecha: '2026-05-02',
      aeronave_id: 'av-900',
      piloto_id: 't-ana',
      copiloto_id: null,
      origen: 'SKAR',
      destino: 'SKBO',
    },
  ])
  controlSimulado.sembrar('servicios_mantenimiento', [
    { id: 's1', aeronave_id: 'av-901', fecha: '2026-04-20', tipo: 'servicio' },
  ])
  controlSimulado.sembrar('tripulante_certificados', [
    { id: 'c1', tripulante_id: 't-ana', tipo: 'medico', fecha: null, nombre_curso: null },
  ])
  controlSimulado.sembrar('sesiones_simulador', [
    { id: 'sim1', tripulante_id: 't-ana', fecha: '2026-03-15', equipo: 'C208' },
  ])
  controlSimulado.sembrar('adjuntos', [
    adjunto('a1', 'hoja-de-vuelo.pdf', { vuelo_id: 'v1' }),
    adjunto('a2', 'orden-de-trabajo.pdf', { servicio_id: 's1' }),
    adjunto('a3', 'medico.pdf', { certificado_id: 'c1', bucket: 'tripulacion-certificados' }),
    adjunto('a4', 'simulador.pdf', {
      sesion_simulador_id: 'sim1',
      bucket: 'simulador-certificados',
    }),
  ])
  controlSimulado.sembrarArchivos('tripulacion-certificados', ['x/a3'])
})

const filas = () =>
  within(screen.getByRole('table', { name: 'Documentos subidos' }))
    .getAllByRole('row')
    .slice(1)

it('reúne los documentos de vuelos, mantenimiento, certificados y simulador', async () => {
  renderizar()
  await screen.findByText('hoja-de-vuelo.pdf')
  expect(filas()).toHaveLength(4)
  expect(filas()[0]).toHaveTextContent('02/05/2026VueloSKAR → SKBOHK900Ana Rojas')
  expect(filas()[1]).toHaveTextContent('Servicio realizadoHK901')
  expect(filas()[2]).toHaveTextContent('15/03/2026SimuladorC208—Ana Rojas')
  expect(filas()[3]).toHaveTextContent('—Certificado de tripulanteCertificado médico')
})

it('simulador sin descripción: muestra «Simulador» sola', async () => {
  controlSimulado.sembrar('sesiones_simulador', [
    { id: 'sim1', tripulante_id: 't-ana', fecha: '2026-03-15', equipo: '' },
  ])
  renderizar()
  await screen.findByText('hoja-de-vuelo.pdf')
  expect(filas()[2]).toHaveTextContent('15/03/2026SimuladorSimulador—Ana Rojas')
})

it('filtra por tipo, aeronave, tripulante y mes', async () => {
  renderizar()
  await screen.findByText('hoja-de-vuelo.pdf')
  const elegir = (etiqueta: string, value: string) =>
    fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } })

  elegir('Tipo de documento', 'mantenimiento')
  expect(filas()).toHaveLength(1)
  elegir('Tipo de documento', '')
  elegir('Tipo de documento', 'simulador')
  expect(filas()).toHaveLength(1)
  expect(filas()[0]).toHaveTextContent('simulador.pdf')
  elegir('Tipo de documento', '')
  elegir('Tripulante', 't-ana')
  expect(filas()).toHaveLength(3)
  elegir('Aeronave', 'av-901')
  expect(screen.getByText('No hay documentos con estos filtros.')).toBeInTheDocument()
  elegir('Aeronave', '')
  elegir('Tripulante', '')
  elegir('Mes', '2026-04')
  expect(filas()).toHaveLength(1)
})

it('«Descargar» pide la URL temporal con el nombre del archivo y no hay cómo borrar', async () => {
  renderizar()
  await screen.findByText('medico.pdf')
  expect(screen.queryByRole('button', { name: /Quitar|Eliminar/ })).not.toBeInTheDocument()
  const antes = window.location
  const assign = vi.fn()
  Object.defineProperty(window, 'location', { configurable: true, value: { assign } })
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Descargar medico.pdf' }))
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(expect.stringContaining('download=medico.pdf')),
    )
  } finally {
    Object.defineProperty(window, 'location', { configurable: true, value: antes })
  }
})

it('si la base falla muestra el error con «Reintentar»', async () => {
  controlSimulado.fallar('adjuntos', 'select', errorPostgrest('42501'))
  renderizar()
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled()
})

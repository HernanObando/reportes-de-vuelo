import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { CertificacionesPage } from './CertificacionesPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// El PDF se prueba en cartasService.test.ts y en src/lib/pdf; aquí se simula para probar la
// pantalla, y la descarga del navegador no se ejecuta.
const simulado = vi.hoisted(() => ({
  generarCertificacion: vi.fn(),
  descargarArchivo: vi.fn(),
}))
vi.mock('../services/cartasService', async (original) => ({
  ...(await original<typeof import('../services/cartasService')>()),
  generarCertificacion: simulado.generarCertificacion,
}))
vi.mock('@/shared/utils/descargas', async (original) => ({
  ...(await original<typeof import('@/shared/utils/descargas')>()),
  descargarArchivo: simulado.descargarArchivo,
}))

const ESPERA = { timeout: 3000 }
const PDF = new Uint8Array([37, 80, 68, 70])

function sembrar() {
  controlSimulado.sembrar('tripulantes', [
    { id: 'p1', nombre: 'PRUEBA Piloto', cargo: 'piloto', documento_identidad: '1', activo: true },
    {
      id: 'p2',
      nombre: 'PRUEBA Copiloto',
      cargo: 'copiloto',
      documento_identidad: null,
      activo: false,
    },
  ])
  controlSimulado.sembrar('tripulante_licencias', [])
}

function renderizar(rol: RolPrueba = 'admin') {
  controlSimulado.conSesion(rol)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorSesion>
        <ProveedorAvisos>
          <CertificacionesPage />
        </ProveedorAvisos>
      </ProveedorSesion>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.generarCertificacion.mockReset()
  simulado.descargarArchivo.mockReset()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-05T15:00:00Z') })
})
afterEach(() => vi.useRealTimers())

describe('Dirección → Certificaciones', () => {
  it('propone el mes anterior y «A quien corresponda»; lista pilotos y copilotos', async () => {
    sembrar()
    renderizar()
    const selector = await screen.findByLabelText('Piloto o copiloto')
    await waitFor(() => expect(selector).toBeEnabled(), ESPERA)
    expect(
      within(selector)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Elige el piloto o copiloto',
      'PRUEBA Copiloto · Copiloto (inactivo)',
      'PRUEBA Piloto · Piloto',
    ])
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-01')
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-11-30')
    expect(screen.getByLabelText('Destinatario')).toHaveValue('A quien corresponda')
  })

  it('sin tripulante o con el periodo al revés no genera y dice por qué', async () => {
    sembrar()
    renderizar()
    const selector = await screen.findByLabelText('Piloto o copiloto')
    await waitFor(() => expect(selector).toBeEnabled(), ESPERA)
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-31' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generar certificación (PDF)' }))
    expect(await screen.findByText('Elige el piloto o copiloto.')).toBeInTheDocument()
    expect(
      screen.getByText('La fecha final no puede ser anterior a la inicial.'),
    ).toBeInTheDocument()
    expect(simulado.generarCertificacion).not.toHaveBeenCalled()
  })

  it('genera, descarga, archiva como documento y aparece en la lista del mes', async () => {
    sembrar()
    simulado.generarCertificacion.mockResolvedValue({
      nombre: 'CERTIFICACION_HORAS_PRUEBA_PILOTO_2026-11-01_2026-11-30.pdf',
      datos: PDF,
      avisos: [],
    })
    renderizar()
    const selector = await screen.findByLabelText('Piloto o copiloto')
    await waitFor(() => expect(selector).toBeEnabled(), ESPERA)
    fireEvent.change(selector, { target: { value: 'p1' } })
    fireEvent.change(screen.getByLabelText('Destinatario'), {
      target: { value: 'Señores\nBanco de Prueba' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generar certificación (PDF)' }))
    expect(
      await screen.findByText(
        'Se descargó CERTIFICACION_HORAS_PRUEBA_PILOTO_2026-11-01_2026-11-30.pdf y quedó en el archivo.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
    const [pedido, tripulantes] = simulado.generarCertificacion.mock.calls[0]
    expect(pedido).toEqual({
      tripulanteId: 'p1',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      destinatario: 'Señores\nBanco de Prueba',
    })
    expect(tripulantes).toHaveLength(2)
    expect(simulado.descargarArchivo).toHaveBeenCalledWith(
      'CERTIFICACION_HORAS_PRUEBA_PILOTO_2026-11-01_2026-11-30.pdf',
      PDF,
      'application/pdf',
    )
    const [documento] = controlSimulado.filas('documentos')
    expect(documento).toMatchObject({ categoria: 'Certificación de horas', fecha: '2026-12-05' })
    const lista = await screen.findByRole(
      'region',
      { name: 'Certificaciones archivadas por mes' },
      ESPERA,
    )
    expect(within(lista).getByText('Diciembre de 2026')).toBeInTheDocument()
    expect(
      within(lista).getByRole('button', {
        name: 'Descargar CERTIFICACION_HORAS_PRUEBA_PILOTO_2026-11-01_2026-11-30.pdf',
      }),
    ).toBeInTheDocument()
  })

  it('marca «Generada por el tripulante» solo en las que pidió el propio tripulante', async () => {
    sembrar()
    const documento = (id: string, nombre: string, solicitante: string | null) => ({
      id,
      nombre,
      categoria: 'Certificación de horas',
      fecha: '2026-12-02',
      ruta: `documentos/${id}/${nombre}`,
      tripulante_solicitante_id: solicitante,
    })
    controlSimulado.sembrar('documentos', [
      documento('d1', 'DEL_TRIPULANTE.pdf', 'p1'),
      documento('d2', 'DE_LA_DIRECCION.pdf', null),
    ])
    renderizar()
    const lista = await screen.findByRole(
      'region',
      { name: 'Certificaciones archivadas por mes' },
      ESPERA,
    )
    const renglon = (nombre: string) => within(lista).getByText(nombre).closest('li')
    expect(renglon('DEL_TRIPULANTE.pdf')).toHaveTextContent('Generada por el tripulante')
    expect(renglon('DE_LA_DIRECCION.pdf')).not.toHaveTextContent('Generada por el tripulante')
  })

  it('si no se puede archivar, avisa que el PDF sí se descargó', async () => {
    sembrar()
    simulado.generarCertificacion.mockResolvedValue({ nombre: 'C.pdf', datos: PDF, avisos: [] })
    controlSimulado.fallarStorage('reportes', 'upload', { statusCode: '403', message: 'denied' })
    renderizar()
    const selector = await screen.findByLabelText('Piloto o copiloto')
    await waitFor(() => expect(selector).toBeEnabled(), ESPERA)
    fireEvent.change(selector, { target: { value: 'p1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generar certificación (PDF)' }))
    expect(
      await screen.findByText(
        'El PDF se descargó, pero no se pudo guardar en el archivo: Solo el director y el admin pueden archivar reportes.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
    expect(simulado.descargarArchivo).toHaveBeenCalled()
  })

  it('si falla la generación, avisa el error y no descarga nada', async () => {
    sembrar()
    simulado.generarCertificacion.mockRejectedValue(new Error('Falla de prueba'))
    renderizar()
    const selector = await screen.findByLabelText('Piloto o copiloto')
    await waitFor(() => expect(selector).toBeEnabled(), ESPERA)
    fireEvent.change(selector, { target: { value: 'p1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generar certificación (PDF)' }))
    expect(await screen.findByRole('alert', {}, ESPERA)).toBeInTheDocument()
    expect(simulado.descargarArchivo).not.toHaveBeenCalled()
  })

  it('lista vacía y error al cargar los tripulantes', async () => {
    controlSimulado.fallar('tripulantes', 'select', errorPostgrest('08006', 'x'))
    renderizar()
    expect(
      await screen.findByText('No se pudieron cargar los pilotos y copilotos', {}, ESPERA),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Todavía no hay certificaciones archivadas.', {}, ESPERA),
    ).toBeInTheDocument()
  })
})

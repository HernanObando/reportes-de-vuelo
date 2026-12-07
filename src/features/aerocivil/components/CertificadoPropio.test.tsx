import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { CertificadoPropio } from './CertificadoPropio'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// El PDF se prueba en cartasService.test.ts; aquí se simula para probar la pantalla.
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
const NOMBRE = 'CERTIFICACION_HORAS_PRUEBA_PILOTO_2026-11-01_2026-11-30.pdf'
const BOTON = { name: 'Generar certificado de horas' }

function sembrar() {
  controlSimulado.sembrar('tripulantes', [
    { id: 'p1', nombre: 'PRUEBA Piloto', cargo: 'piloto', documento_identidad: '1', activo: true },
    { id: 'o1', nombre: 'PRUEBA Operador', cargo: 'operador', activo: true },
  ])
  controlSimulado.sembrar('tripulante_licencias', [])
}

function renderizar(tripulanteId: string) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <CertificadoPropio tripulanteId={tripulanteId} />
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
}

const botonListo = async () => {
  const boton = await screen.findByRole('button', BOTON)
  await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
  return boton
}

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.generarCertificacion.mockReset()
  simulado.generarCertificacion.mockResolvedValue({ nombre: NOMBRE, datos: PDF, avisos: [] })
  simulado.descargarArchivo.mockReset()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-05T15:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Mis Datos → certificado de horas', () => {
  it('genera la suya (con la línea de solicitud), la descarga y la archiva a su nombre', async () => {
    sembrar()
    renderizar('p1')
    const boton = await botonListo()
    // Sin selector de tripulante: solo puede generar la propia.
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Destinatario')).toHaveValue('A quien corresponda')
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-11-01')
    expect(screen.getByLabelText('Hasta')).toHaveValue('2026-11-30')
    fireEvent.click(boton)
    expect(
      await screen.findByText(`Se descargó ${NOMBRE} y quedó en el archivo.`, {}, ESPERA),
    ).toBeInTheDocument()

    const [pedido, tripulantes, , opciones] = simulado.generarCertificacion.mock.calls[0]
    expect(pedido).toEqual({
      tripulanteId: 'p1',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      destinatario: 'A quien corresponda',
    })
    expect(tripulantes.map((t: { id: string }) => t.id)).toEqual(['p1'])
    expect(opciones).toEqual({ solicitadaPorTripulante: true })
    expect(simulado.descargarArchivo).toHaveBeenCalledWith(NOMBRE, PDF, 'application/pdf')

    const [documento] = controlSimulado.filas('documentos')
    expect(documento).toMatchObject({
      nombre: NOMBRE,
      categoria: 'Certificación de horas',
      fecha: '2026-12-05',
      tripulante_solicitante_id: 'p1',
      ruta: `documentos/solicitadas/p1/${String(documento.id)}/${NOMBRE}`,
    })
    expect(controlSimulado.archivos('reportes')).toEqual([documento.ruta])
  })

  it('periodo al revés: no genera y dice por qué', async () => {
    sembrar()
    renderizar('p1')
    const boton = await botonListo()
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-31' } })
    fireEvent.click(boton)
    expect(
      await screen.findByText('La fecha final no puede ser anterior a la inicial.'),
    ).toBeInTheDocument()
    expect(simulado.generarCertificacion).not.toHaveBeenCalled()
  })

  it('si no se puede archivar, avisa que el PDF sí se descargó', async () => {
    sembrar()
    controlSimulado.fallar('documentos', 'insert', errorPostgrest('42501', 'rls'))
    renderizar('p1')
    fireEvent.click(await botonListo())
    expect(
      await screen.findByText(
        'El PDF se descargó, pero no se pudo guardar en el archivo: No tienes permiso para archivar esta certificación.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
    expect(simulado.descargarArchivo).toHaveBeenCalled()
  })

  const documento = (id: string, nombre: string, solicitante: string | null, fecha: string) => ({
    id,
    nombre,
    categoria: 'Certificación de horas',
    fecha,
    ruta: `documentos/solicitadas/${solicitante}/${id}/${nombre}`,
    tripulante_solicitante_id: solicitante,
  })
  const lista = () => screen.findByRole('region', { name: 'Mis certificados por mes' }, ESPERA)

  it('lista solo las que él generó, con fecha y periodo, agrupadas por mes', async () => {
    sembrar()
    controlSimulado.sembrar('documentos', [
      documento('d1', NOMBRE, 'p1', '2026-12-02'),
      documento('d2', 'SIN_PERIODO.pdf', 'p1', '2026-11-03'),
      documento('d3', 'DE_OTRO.pdf', 'p2', '2026-12-02'),
      documento('d4', 'DE_LA_DIRECCION.pdf', null, '2026-12-02'),
    ])
    renderizar('p1')
    const mia = await lista()
    expect(within(mia).getAllByRole('listitem')).toHaveLength(2)
    expect(within(mia).getByText('Diciembre de 2026')).toBeInTheDocument()
    expect(within(mia).getByText('Noviembre de 2026')).toBeInTheDocument()
    expect(within(mia).getByText(NOMBRE).closest('li')).toHaveTextContent(
      'expedida el 02/12/2026 · periodo del 01/11/2026 al 30/11/2026',
    )
    expect(within(mia).getByText('SIN_PERIODO.pdf').closest('li')).not.toHaveTextContent('periodo')
    expect(within(mia).queryByText('DE_OTRO.pdf')).not.toBeInTheDocument()
    expect(within(mia).queryByText('DE_LA_DIRECCION.pdf')).not.toBeInTheDocument()
  })

  it('«Ver» abre una pestaña y «Descargar» pide la URL con el nombre', async () => {
    sembrar()
    const fila = documento('d1', NOMBRE, 'p1', '2026-12-02')
    controlSimulado.sembrar('documentos', [fila])
    controlSimulado.sembrarArchivos('reportes', [fila.ruta])
    const ventana = { location: { href: '' }, close: vi.fn(), opener: {} }
    vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window)
    const ir = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign: ir })
    renderizar('p1')
    const mia = await lista()
    const url = `https://simulado.test/reportes/${fila.ruta}?expira=60`
    fireEvent.click(within(mia).getByRole('button', { name: `Ver ${NOMBRE}` }))
    await waitFor(() => expect(ventana.location.href).toBe(url), ESPERA)
    fireEvent.click(within(mia).getByRole('button', { name: `Descargar ${NOMBRE}` }))
    await waitFor(() => expect(ir).toHaveBeenCalledWith(`${url}&download=${NOMBRE}`), ESPERA)
  })

  it('sin ninguna lo dice, y al generar aparece en la lista', async () => {
    sembrar()
    renderizar('p1')
    expect(
      await screen.findByText('Todavía no has generado certificados.', {}, ESPERA),
    ).toBeInTheDocument()
    fireEvent.click(await botonListo())
    expect(within(await lista()).getByText(NOMBRE)).toBeInTheDocument()
  })

  it('si no se puede cargar la lista, lo dice y deja reintentar', async () => {
    sembrar()
    controlSimulado.fallar('documentos', 'select', errorPostgrest('08006', 'x'))
    renderizar('p1')
    expect(
      await screen.findByText('No se pudieron cargar tus certificados', {}, ESPERA),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(
      await screen.findByText('Todavía no has generado certificados.', {}, ESPERA),
    ).toBeInTheDocument()
  })

  it('quien no es piloto ni copiloto no la ve', async () => {
    sembrar()
    renderizar('o1')
    await waitFor(() => expect(screen.queryByRole('button', BOTON)).not.toBeInTheDocument(), ESPERA)
  })
})

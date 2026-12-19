import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { NOMBRE_FICTICIO_DEL_DIRECTOR, pngDeFirmaFicticia } from '@/test/firmaFicticia'
import {
  controlSimulado,
  supabaseSimulado,
  USUARIOS_PRUEBA,
  type RolPrueba,
} from '@/test/supabaseSimulado'
import { ReportesAerocivilPage } from './ReportesAerocivilPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// La generación con firma se prueba en src/lib/excel (firmaEnHoja) y src/lib/pdf (carta); aquí
// se simula para probar la casilla, la contraseña y el registro de documentos firmados.
const simulado = vi.hoisted(() => ({
  generarArchivo: vi.fn(),
  generarPdf: vi.fn(),
  generarCartaDeEstadistica: vi.fn(),
  descargarArchivo: vi.fn(),
}))
vi.mock('../services/reportesService', async (original) => ({
  ...(await original<typeof import('../services/reportesService')>()),
  generarArchivo: simulado.generarArchivo,
  generarPdf: simulado.generarPdf,
}))
vi.mock('../services/cartasService', async (original) => ({
  ...(await original<typeof import('../services/cartasService')>()),
  generarCartaDeEstadistica: simulado.generarCartaDeEstadistica,
}))
vi.mock('@/shared/utils/descargas', async (original) => ({
  ...(await original<typeof import('@/shared/utils/descargas')>()),
  descargarArchivo: simulado.descargarArchivo,
}))

const ESPERA = { timeout: 3000 }
const DIRECTOR = USUARIOS_PRUEBA.director.id
/** Otro usuario director (ficticio) que subió la firma cargada. */
const OTRO_DIRECTOR = 'u-otro-director'
const rutaDeFirma = (dueno: string) => `director/${dueno}/0b9f3f53-7a4e-4f0e-9a51-2f1f3c1d2e10.png`
const PNG = pngDeFirmaFicticia(360, 120)

function sembrar({ conFirma, dueno = DIRECTOR }: { conFirma: boolean; dueno?: string }) {
  const ruta = rutaDeFirma(dueno)
  controlSimulado.sembrar('compania', [
    {
      id: 'c1',
      director_operaciones: NOMBRE_FICTICIO_DEL_DIRECTOR,
      firma_ruta: conFirma ? ruta : null,
      firma_usuario_id: conFirma ? dueno : null,
      firma_actualizada_en: conFirma ? '2026-12-19T12:00:00Z' : null,
      codigo_control_vuelos: 'CV-1',
      revision_control_vuelos: 'Rev. Original',
      fecha_revision_control_vuelos: 'Abril de 2025',
      codigo_horas: 'H-1',
      revision_horas: 'Rev. Original',
      fecha_revision_horas: 'Abril de 2025',
      codigo_programacion: 'P-1',
      revision_programacion: 'Rev. Original',
      fecha_revision_programacion: 'Abril de 2025',
    },
  ])
  if (conFirma) controlSimulado.sembrarContenido('firmas', ruta, PNG)
  controlSimulado.sembrar('aeronaves', [])
  controlSimulado.sembrar('tripulantes_directorio', [])
  controlSimulado.sembrar('vuelos', [])
  controlSimulado.sembrar('horas_importadas', [])
  controlSimulado.sembrar('programacion_dias', [])
}

function renderizar(rol: RolPrueba) {
  controlSimulado.conSesion(rol)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorSesion>
        <ProveedorAvisos>
          <ReportesAerocivilPage />
        </ProveedorAvisos>
      </ProveedorSesion>
    </QueryClientProvider>,
  )
}

function elegirMes(mes: string) {
  fireEvent.change(screen.getByLabelText('Mes'), { target: { value: mes } })
}

/** Bytes guardados en el archivo de reportes (bucket «reportes»). */
async function bytesArchivados(ruta: string) {
  const { data, error } = await supabaseSimulado.storage.from('reportes').download(ruta)
  if (error || !data) throw new Error(`No está en el archivo: ${ruta}`)
  return [...new Uint8Array(await data.arrayBuffer())]
}

/** Marca la casilla, pide la descarga y firma con la contraseña correcta. */
async function firmarCon(casilla: HTMLElement, boton: HTMLElement, titulo: string) {
  await waitFor(() => expect(casilla).toBeEnabled(), ESPERA)
  fireEvent.click(casilla)
  fireEvent.click(boton)
  const dialogo = await screen.findByRole('dialog', { name: titulo })
  fireEvent.change(within(dialogo).getByLabelText('Tu contraseña'), {
    target: { value: 'clave-de-prueba' },
  })
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Firmar' }))
}

/** El renglón de un libro en la lista de descargas. */
async function renglon(etiqueta: string) {
  const lista = await screen.findByRole('list', { name: 'Libros para descargar' })
  const boton = within(lista).getByRole('button', { name: `Descargar ${etiqueta.toLowerCase()}` })
  return { boton, li: boton.closest('li') as HTMLElement }
}

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.generarArchivo.mockReset()
  simulado.generarPdf.mockReset()
  simulado.generarCartaDeEstadistica.mockReset()
  simulado.descargarArchivo.mockReset()
  simulado.generarArchivo.mockResolvedValue({
    nombre: 'HORAS_PILOTOS_2026-12.xlsx',
    datos: new Uint8Array([1]),
    avisos: [],
  })
})

describe('Firma del Director de operaciones en los reportes', () => {
  it('el admin no ve la casilla «Incluir mi firma» y genera sin firma', async () => {
    sembrar({ conFirma: true })
    renderizar('admin')
    elegirMes('2026-12')
    const { boton } = await renglon('Horas de pilotos')
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    expect(screen.queryByLabelText('Incluir mi firma')).not.toBeInTheDocument()
    fireEvent.click(boton)
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled(), ESPERA)
    expect(simulado.generarArchivo.mock.calls[0][4]).toBeUndefined()
    expect(controlSimulado.filas('documentos_firmados')).toEqual([])
  })

  it('el director sin firma cargada ve la casilla deshabilitada con «Sube tu firma en Configuración»', async () => {
    sembrar({ conFirma: false })
    renderizar('director')
    elegirMes('2026-12')
    const { li } = await renglon('Horas de pilotos')
    const casilla = await within(li).findByLabelText('Incluir mi firma')
    await waitFor(() => expect(casilla).toBeDisabled(), ESPERA)
    expect(within(li).getByText('Sube tu firma en Configuración')).toBeInTheDocument()
    // Hay casilla en horas, programación cumplida, programada y la carta; no en el control.
    expect(screen.getAllByLabelText('Incluir mi firma')).toHaveLength(4)
    const { li: control } = await renglon('Control de vuelos')
    expect(within(control).queryByLabelText('Incluir mi firma')).not.toBeInTheDocument()
  })

  it('firma cargada por otro usuario: la casilla sale deshabilitada con «La firma cargada pertenece a otro usuario»', async () => {
    sembrar({ conFirma: true, dueno: OTRO_DIRECTOR })
    renderizar('director')
    elegirMes('2026-12')
    const { li } = await renglon('Horas de pilotos')
    const casilla = await within(li).findByLabelText('Incluir mi firma')
    expect(
      await within(li).findByText('La firma cargada pertenece a otro usuario', {}, ESPERA),
    ).toBeInTheDocument()
    expect(casilla).toBeDisabled()
    expect(casilla).not.toBeChecked()
    for (const otra of screen.getAllByLabelText('Incluir mi firma')) expect(otra).toBeDisabled()
  })

  it('sin la casilla marcada, el director genera como hoy: sin firma ni contraseña', async () => {
    sembrar({ conFirma: true })
    renderizar('director')
    elegirMes('2026-12')
    const { boton } = await renglon('Horas de pilotos')
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    fireEvent.click(boton)
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled(), ESPERA)
    expect(screen.queryByLabelText('Tu contraseña')).not.toBeInTheDocument()
    expect(simulado.generarArchivo.mock.calls[0][4]).toBeUndefined()
  })

  it('contraseña incorrecta: «Contraseña incorrecta», no firma ni descarga', async () => {
    sembrar({ conFirma: true })
    renderizar('director')
    elegirMes('2026-12')
    const { boton, li } = await renglon('Horas de pilotos')
    const casilla = await within(li).findByLabelText('Incluir mi firma', {}, ESPERA)
    await waitFor(() => expect(casilla).toBeEnabled(), ESPERA)
    fireEvent.click(casilla)
    fireEvent.click(boton)
    const dialogo = await screen.findByRole('dialog', { name: 'Firmar horas de pilotos (Excel)' })
    fireEvent.change(within(dialogo).getByLabelText('Tu contraseña'), {
      target: { value: 'otra-clave' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Firmar' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Contraseña incorrecta')
    expect(simulado.generarArchivo).not.toHaveBeenCalled()
    expect(simulado.descargarArchivo).not.toHaveBeenCalled()
    expect(controlSimulado.filas('documentos_firmados')).toEqual([])
  })

  it('contraseña correcta: genera con la firma, la registra y luego descarga', async () => {
    sembrar({ conFirma: true })
    renderizar('director')
    elegirMes('2026-12')
    const { boton, li } = await renglon('Horas de pilotos')
    const casilla = await within(li).findByLabelText('Incluir mi firma', {}, ESPERA)
    await waitFor(() => expect(casilla).toBeEnabled(), ESPERA)
    fireEvent.click(casilla)
    fireEvent.click(boton)
    const dialogo = await screen.findByRole('dialog', { name: 'Firmar horas de pilotos (Excel)' })
    fireEvent.change(within(dialogo).getByLabelText('Tu contraseña'), {
      target: { value: 'clave-de-prueba' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Firmar' }))
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled(), ESPERA)
    const [libro, mes, , , firma] = simulado.generarArchivo.mock.calls[0]
    expect([libro, mes]).toEqual(['horas', '2026-12'])
    expect(firma).toEqual({ png: PNG, ancho: 360, alto: 120 })
    expect(controlSimulado.filas('documentos_firmados')).toEqual([
      expect.objectContaining({
        tipo: 'horas_pilotos',
        formato: 'excel',
        para_quien: 'Aerocivil',
        periodo_desde: '2026-12-01',
        periodo_hasta: '2026-12-31',
        nombre_archivo: 'HORAS_PILOTOS_2026-12.xlsx',
        tripulante_id: null,
      }),
    ])
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: /Firmar/ })).not.toBeInTheDocument(),
    )
  })

  it('si no se puede registrar la firma, no entrega el documento', async () => {
    sembrar({ conFirma: true })
    controlSimulado.fallar('documentos_firmados', 'insert', { code: '42501', message: 'x' })
    renderizar('director')
    elegirMes('2026-12')
    const { boton, li } = await renglon('Horas de pilotos')
    const casilla = await within(li).findByLabelText('Incluir mi firma', {}, ESPERA)
    await waitFor(() => expect(casilla).toBeEnabled(), ESPERA)
    fireEvent.click(casilla)
    fireEvent.click(boton)
    const dialogo = await screen.findByRole('dialog', { name: 'Firmar horas de pilotos (Excel)' })
    fireEvent.change(within(dialogo).getByLabelText('Tu contraseña'), {
      target: { value: 'clave-de-prueba' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Firmar' }))
    expect(await within(dialogo).findByRole('alert', {}, ESPERA)).toBeInTheDocument()
    expect(simulado.descargarArchivo).not.toHaveBeenCalled()
  })

  it('carta de estadística firmada: pasa la firma y registra «estadística mensual»', async () => {
    sembrar({ conFirma: true })
    // La descargada lleva la firma (bytes [2]); la del archivo se genera otra vez sin ella ([3]).
    simulado.generarCartaDeEstadistica.mockImplementation(
      (_mes: string, _datos: unknown, _destinatario: string, _ahora: Date, firma?: unknown) =>
        Promise.resolve({
          nombre: 'ESTADISTICA_2026-12.pdf',
          datos: new Uint8Array([firma ? 2 : 3]),
          estadistica: null,
        }),
    )
    renderizar('director')
    elegirMes('2026-12')
    const casillas = await screen.findAllByLabelText('Incluir mi firma')
    const casillaCarta = casillas[casillas.length - 1]
    await waitFor(() => expect(casillaCarta).toBeEnabled(), ESPERA)
    fireEvent.click(casillaCarta)
    fireEvent.click(screen.getByRole('button', { name: /Descargar carta/ }))
    const dialogo = await screen.findByRole('dialog', { name: 'Firmar la carta de estadística' })
    fireEvent.change(within(dialogo).getByLabelText('Tu contraseña'), {
      target: { value: 'clave-de-prueba' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Firmar' }))
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled(), ESPERA)
    expect(simulado.generarCartaDeEstadistica.mock.calls[0][4]).toEqual({
      png: PNG,
      ancho: 360,
      alto: 120,
    })
    expect(controlSimulado.filas('documentos_firmados')).toEqual([
      expect.objectContaining({ tipo: 'estadistica_mensual', formato: 'pdf' }),
    ])
    // Se descarga la firmada; en el archivo de reportes queda la versión sin firma.
    expect([...(simulado.descargarArchivo.mock.calls[0][1] as Uint8Array)]).toEqual([2])
    await waitFor(() => expect(simulado.generarCartaDeEstadistica).toHaveBeenCalledTimes(2))
    expect(simulado.generarCartaDeEstadistica.mock.calls[1][4]).toBeUndefined()
    await waitFor(() =>
      expect(controlSimulado.archivos('reportes')).toContain(
        'mensuales/2026-12/ESTADISTICA_2026-12.pdf',
      ),
    )
    expect(await bytesArchivados('mensuales/2026-12/ESTADISTICA_2026-12.pdf')).toEqual([3])
    expect(
      await screen.findByText(
        'Se descargó ESTADISTICA_2026-12.pdf con tu firma. En el archivo quedó la versión sin firma.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
  })

  it('PDF de horas firmado: se descarga con la firma y se archiva SIEMPRE la versión sin firma', async () => {
    sembrar({ conFirma: true })
    simulado.generarPdf.mockImplementation(
      (_libro: string, _mes: string, _datos: unknown, _ahora: Date, firma?: unknown) =>
        Promise.resolve({
          tipo: 'archivo',
          archivo: {
            nombre: 'HORAS_PILOTOS_2026-12.pdf',
            datos: new Uint8Array([firma ? 7 : 8]),
            avisos: [],
          },
        }),
    )
    renderizar('director')
    elegirMes('2026-12')
    const { li } = await renglon('Horas de pilotos')
    const casilla = await within(li).findByLabelText('Incluir mi firma', {}, ESPERA)
    const botonPdf = within(li).getByRole('button', { name: 'Descargar horas de pilotos en PDF' })
    await firmarCon(casilla, botonPdf, 'Firmar horas de pilotos (PDF)')
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled(), ESPERA)
    expect(simulado.generarPdf.mock.calls[0][4]).toEqual({ png: PNG, ancho: 360, alto: 120 })
    expect([...(simulado.descargarArchivo.mock.calls[0][1] as Uint8Array)]).toEqual([7])
    expect(controlSimulado.filas('documentos_firmados')).toEqual([
      expect.objectContaining({ tipo: 'horas_pilotos', formato: 'pdf' }),
    ])
    await waitFor(() =>
      expect(controlSimulado.archivos('reportes')).toContain(
        'mensuales/2026-12/HORAS_PILOTOS_2026-12.pdf',
      ),
    )
    expect(simulado.generarPdf).toHaveBeenCalledTimes(2)
    expect(simulado.generarPdf.mock.calls[1][4]).toBeUndefined()
    expect(await bytesArchivados('mensuales/2026-12/HORAS_PILOTOS_2026-12.pdf')).toEqual([8])
  })

  it('PDF sin firma: se genera una sola vez y esa misma versión se archiva', async () => {
    sembrar({ conFirma: true })
    simulado.generarPdf.mockResolvedValue({
      tipo: 'archivo',
      archivo: { nombre: 'HORAS_PILOTOS_2026-12.pdf', datos: new Uint8Array([8]), avisos: [] },
    })
    renderizar('director')
    elegirMes('2026-12')
    const { li } = await renglon('Horas de pilotos')
    const botonPdf = within(li).getByRole('button', { name: 'Descargar horas de pilotos en PDF' })
    await waitFor(() => expect(botonPdf).toBeEnabled(), ESPERA)
    fireEvent.click(botonPdf)
    await waitFor(() =>
      expect(controlSimulado.archivos('reportes')).toContain(
        'mensuales/2026-12/HORAS_PILOTOS_2026-12.pdf',
      ),
    )
    expect(simulado.generarPdf).toHaveBeenCalledTimes(1)
    expect(simulado.generarPdf.mock.calls[0][4]).toBeUndefined()
    expect(await bytesArchivados('mensuales/2026-12/HORAS_PILOTOS_2026-12.pdf')).toEqual([8])
  })
})

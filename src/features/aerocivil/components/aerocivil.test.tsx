import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest } from '@/test/supabaseSimulado'
import { ReportesAerocivilPage } from './ReportesAerocivilPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// La generación del archivo se prueba en reportesService.test.ts y en src/lib/excel; aquí se
// simula para probar la pantalla, y la descarga del navegador no se ejecuta.
const simulado = vi.hoisted(() => ({
  generarArchivo: vi.fn(),
  generarPdf: vi.fn(),
  descargarArchivo: vi.fn(),
}))
vi.mock('../services/reportesService', async (original) => ({
  ...(await original<typeof import('../services/reportesService')>()),
  generarArchivo: simulado.generarArchivo,
  generarPdf: simulado.generarPdf,
}))
vi.mock('@/shared/utils/descargas', async (original) => ({
  ...(await original<typeof import('@/shared/utils/descargas')>()),
  descargarArchivo: simulado.descargarArchivo,
}))

const ESPERA = { timeout: 3000 }

function sembrar() {
  controlSimulado.sembrar('compania', [
    {
      id: 'c1',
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
  controlSimulado.sembrar('aeronaves', [
    { id: 'a1', matricula: 'HK900', modelo: 'C208B', activa: true },
  ])
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-ana', nombre: 'Ana Piloto', cargo: 'piloto', activo: true },
    { id: 't-oscar', nombre: 'Óscar Operador', cargo: 'operador', activo: true },
  ])
  controlSimulado.sembrar('vuelos', [
    {
      id: 'v1',
      fecha: '2026-12-04',
      numero_hoja: '185',
      aeronave_id: 'a1',
      origen: 'SKBO',
      destino: 'SKAR',
      hora_encendido: '08:00:00',
      hora_apagado: '13:00:00',
      hora_despegue: '08:10:00',
      hora_aterrizaje: '12:50:00',
      tiempo_total_min: 300,
      tiempo_vuelo_min: 280,
      piloto_id: 't-ana',
      copiloto_id: null,
      operador: null,
      observaciones: null,
    },
  ])
  controlSimulado.sembrar('horas_importadas', [])
  controlSimulado.sembrar('programacion_dias', [
    {
      id: 'pd1',
      tripulante_id: 't-ana',
      fecha: '2026-12-02',
      estado_programado: 'libre',
      estado_cumplido: null,
    },
  ])
}

function renderizar() {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <ReportesAerocivilPage />
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
}

function elegirMes(mes: string) {
  fireEvent.change(screen.getByLabelText('Mes'), { target: { value: mes } })
}

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.generarArchivo.mockReset()
  simulado.generarPdf.mockReset()
  simulado.descargarArchivo.mockReset()
})

describe('Aerocivil → Reportes', () => {
  it('vista previa del mes: vuelos, horas con nivel de fatiga y programación cumplida', async () => {
    sembrar()
    renderizar()
    elegirMes('2026-12')
    const vuelos = await screen.findByRole(
      'region',
      { name: 'Vuelos de diciembre de 2026' },
      ESPERA,
    )
    expect(within(vuelos).getByText('04/12/2026')).toBeInTheDocument()
    expect(within(vuelos).getByText('HK900')).toBeInTheDocument()
    expect(within(vuelos).getByText('5:00')).toBeInTheDocument()
    expect(within(vuelos).getByText('4:40')).toBeInTheDocument()
    // Como en el Excel: «Capt.» antes del nombre.
    expect(within(vuelos).getByText('Capt. Ana Piloto')).toBeInTheDocument()

    const horas = screen.getByRole('region', { name: 'Horas por piloto · diciembre de 2026' })
    const fila = within(horas).getByRole('row', { name: /Capt\. Ana Piloto/ })
    // 5 h en un día: 55 % del límite diario de 9 h → ámbar.
    expect(fila).toHaveTextContent('AMBAR 55 %')
    expect(within(horas).queryByText('Óscar Operador')).not.toBeInTheDocument()

    const programacion = screen.getByRole('region', {
      name: 'Programación cumplida · diciembre de 2026',
    })
    const celdas = within(
      within(programacion).getByRole('row', { name: /Capt\. Ana Piloto/ }),
    ).getAllByRole('cell')
    // Día 2 programado LIBRE; día 4 con vuelo reportado → V.
    expect(celdas[1]).toHaveTextContent('L')
    expect(celdas[3]).toHaveTextContent('V')
    expect(celdas).toHaveLength(31)
  })

  it('mensajes claros cuando el mes no tiene datos', async () => {
    sembrar()
    renderizar()
    elegirMes('2026-06')
    expect(
      await screen.findByText('No hay vuelos registrados en junio de 2026.', {}, ESPERA),
    ).toBeInTheDocument()
    expect(screen.getByText('Ningún piloto tiene horas en junio de 2026.')).toBeInTheDocument()
    expect(screen.getByText('No hay programación en junio de 2026.')).toBeInTheDocument()
  })

  it('descarga el libro elegido y muestra los avisos de la generación', async () => {
    sembrar()
    const datos = new Uint8Array([1, 2, 3])
    simulado.generarArchivo.mockResolvedValue({
      nombre: 'CONTROL_VUELOS_2026-12.xlsx',
      datos,
      avisos: ['Se agregó una hoja para las aeronaves que no tenían: «C208B HK900».'],
    })
    renderizar()
    elegirMes('2026-12')
    const boton = await screen.findByRole('button', { name: 'Descargar control de vuelos' })
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    fireEvent.click(boton)
    expect(
      await screen.findByText('Se descargó CONTROL_VUELOS_2026-12.xlsx.', {}, ESPERA),
    ).toBeInTheDocument()
    expect(screen.getByText(/Se agregó una hoja para las aeronaves/)).toBeInTheDocument()
    const [libro, mes, datosDelAnio, ahora] = simulado.generarArchivo.mock.calls[0]
    expect([libro, mes, datosDelAnio.anio, datosDelAnio.encabezados.control.codigo]).toEqual([
      'control',
      '2026-12',
      2026,
      'CV-1',
    ])
    expect(ahora).toBeInstanceOf(Date)
    expect(simulado.descargarArchivo).toHaveBeenCalledWith(
      'CONTROL_VUELOS_2026-12.xlsx',
      datos,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
  })

  it('si la generación falla, lo dice y no descarga', async () => {
    sembrar()
    simulado.generarArchivo.mockRejectedValue(
      new Error('No se pudo descargar la plantilla del reporte.'),
    )
    renderizar()
    elegirMes('2026-12')
    const boton = await screen.findByRole('button', { name: 'Descargar programación cumplida' })
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    fireEvent.click(boton)
    expect(
      await screen.findByText('No se pudo descargar la plantilla del reporte.', {}, ESPERA),
    ).toBeInTheDocument()
    expect(simulado.generarArchivo.mock.calls[0][0]).toBe('cumplida')
    expect(simulado.descargarArchivo).not.toHaveBeenCalled()
  })

  it('botones «PDF» al lado de los de Excel (la programación programada no tiene PDF)', async () => {
    sembrar()
    renderizar()
    for (const nombre of [
      'Descargar control de vuelos en PDF',
      'Descargar horas de pilotos en PDF',
      'Descargar programación cumplida en PDF',
    ]) {
      const boton = await screen.findByRole('button', { name: nombre }, ESPERA)
      expect(boton).toHaveTextContent('PDF')
      await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    }
    expect(
      screen.queryByRole('button', { name: 'Descargar programación programada en PDF' }),
    ).not.toBeInTheDocument()
  })

  it('descarga el PDF y muestra los avisos de la generación', async () => {
    sembrar()
    const datos = new Uint8Array([37, 80, 68, 70])
    simulado.generarPdf.mockResolvedValue({
      tipo: 'archivo',
      archivo: {
        nombre: 'HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_2026-12.pdf',
        datos,
        avisos: ['Aviso de prueba del PDF.'],
      },
    })
    renderizar()
    elegirMes('2026-12')
    const boton = await screen.findByRole('button', { name: 'Descargar horas de pilotos en PDF' })
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    fireEvent.click(boton)
    expect(
      await screen.findByText(
        'Se descargó HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_2026-12.pdf.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Aviso de prueba del PDF.')).toBeInTheDocument()
    const [libro, mes, datosDelAnio] = simulado.generarPdf.mock.calls[0]
    expect([libro, mes, datosDelAnio.anio]).toEqual(['horas', '2026-12', 2026])
    expect(simulado.descargarArchivo).toHaveBeenCalledWith(
      'HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_2026-12.pdf',
      datos,
      'application/pdf',
    )
    expect(simulado.generarArchivo).not.toHaveBeenCalled()
  })

  it('sin datos para el PDF: mensaje claro y no descarga', async () => {
    sembrar()
    const mensaje =
      'No hay vuelos registrados de enero a junio de 2026 en ninguna aeronave: no se generó el PDF de control de vuelos.'
    simulado.generarPdf.mockResolvedValue({ tipo: 'sin_datos', mensaje })
    renderizar()
    elegirMes('2026-06')
    const boton = await screen.findByRole('button', { name: 'Descargar control de vuelos en PDF' })
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    fireEvent.click(boton)
    expect(await screen.findByText(mensaje, {}, ESPERA)).toBeInTheDocument()
    expect(simulado.generarPdf.mock.calls[0][0]).toBe('control')
    expect(simulado.descargarArchivo).not.toHaveBeenCalled()
  })

  it('si el PDF falla, lo dice y no descarga', async () => {
    sembrar()
    simulado.generarPdf.mockRejectedValue(new Error('No se pudo descargar la letra del PDF.'))
    renderizar()
    elegirMes('2026-12')
    const boton = await screen.findByRole('button', {
      name: 'Descargar programación cumplida en PDF',
    })
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    fireEvent.click(boton)
    expect(
      await screen.findByText('No se pudo descargar la letra del PDF.', {}, ESPERA),
    ).toBeInTheDocument()
    expect(simulado.descargarArchivo).not.toHaveBeenCalled()
  })

  it('sin la configuración de la compañía o con error de la base, no deja descargar', async () => {
    sembrar()
    controlSimulado.vaciar('compania')
    renderizar()
    expect(
      await screen.findByText(/Falta la configuración de la compañía/, {}, ESPERA),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Descargar horas de pilotos' })).toBeDisabled()
  })

  it('error al leer los vuelos: mensaje con reintento', async () => {
    sembrar()
    controlSimulado.fallar('vuelos', 'select', errorPostgrest('42501'))
    renderizar()
    expect(
      await screen.findByText('No se pudieron cargar los datos de los reportes', {}, ESPERA),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reintentar/ })).toBeInTheDocument()
  })
})

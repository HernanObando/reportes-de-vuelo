import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { ReportesAerocivilPage } from './ReportesAerocivilPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// La generación del archivo se prueba en reportesService.test.ts y en src/lib/excel; aquí se
// simula para probar la pantalla, y la descarga del navegador no se ejecuta.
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

function renderizar(rol: RolPrueba = 'admin') {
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

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.generarArchivo.mockReset()
  simulado.generarPdf.mockReset()
  simulado.generarCartaDeEstadistica.mockReset()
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
    expect(within(vuelos).getByText('05:00')).toBeInTheDocument()
    expect(within(vuelos).getByText('04:40')).toBeInTheDocument()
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

  it('descarga el PDF, lo archiva (bucket, tablas y foto de la estadística) y muestra los avisos', async () => {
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
        'Se descargó HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_2026-12.pdf y quedó en el archivo.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Aviso de prueba del PDF.')).toBeInTheDocument()
    const ruta = 'mensuales/2026-12/HORAS_DIARIAS_QUINCENALES_MENSUALES_PILOTOS_2026-12.pdf'
    expect(controlSimulado.archivos('reportes')).toEqual([ruta])
    const [reporte] = controlSimulado.filas('reportes_mensuales')
    expect(reporte.periodo).toBe('2026-12-01')
    expect(reporte.estadisticas).toMatchObject({
      anioMes: '2026-12',
      vuelos: 1,
      tiempoTotalMin: 300,
    })
    expect(controlSimulado.filas('reportes_mensuales_archivos')).toMatchObject([
      { reporte_id: reporte.id, tipo: 'horas_tripulacion', ruta },
    ])
    // La lista del archivo muestra el PDF del mes.
    const archivo = await screen.findByRole(
      'region',
      { name: 'Reportes archivados por mes' },
      ESPERA,
    )
    expect(within(archivo).getByText('Diciembre de 2026')).toBeInTheDocument()
    expect(within(archivo).getByText('Horas de pilotos')).toBeInTheDocument()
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

  it('si el PDF no se puede archivar, avisa que sí se descargó', async () => {
    sembrar()
    simulado.generarPdf.mockResolvedValue({
      tipo: 'archivo',
      archivo: { nombre: 'CONTROL.pdf', datos: new Uint8Array([37]), avisos: [] },
    })
    controlSimulado.fallarStorage('reportes', 'upload', { statusCode: '403', message: 'denied' })
    renderizar()
    elegirMes('2026-12')
    const boton = await screen.findByRole('button', { name: 'Descargar control de vuelos en PDF' })
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    fireEvent.click(boton)
    expect(
      await screen.findByText(
        'El PDF se descargó, pero no se pudo guardar en el archivo: Solo el director y el admin pueden archivar reportes.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
    expect(simulado.descargarArchivo).toHaveBeenCalled()
    expect(controlSimulado.filas('reportes_mensuales_archivos')).toEqual([])
  })

  it('carta de estadística: destinatario por defecto, editable, descarga y archivo', async () => {
    sembrar()
    const datos = new Uint8Array([37, 80, 68, 70])
    simulado.generarCartaDeEstadistica.mockImplementation(
      async (anioMes: string, d: { vuelosParaEstadistica: unknown[] }) => ({
        nombre: `ESTADISTICA_MENSUAL_${anioMes}.pdf`,
        datos,
        avisos: [],
        estadistica: { anioMes, vuelos: d.vuelosParaEstadistica.length },
      }),
    )
    renderizar()
    elegirMes('2026-12')
    expect(
      await screen.findByText('Carta de estadística · diciembre de 2026', {}, ESPERA),
    ).toBeInTheDocument()
    const campo = screen.getByLabelText('Destinatario')
    expect(campo).toHaveValue('Unidad Administrativa Especial de Aeronáutica Civil')
    fireEvent.change(campo, { target: { value: 'Señores\nAerocivil Regional' } })
    const boton = screen.getByRole('button', { name: 'Descargar carta de estadística (PDF)' })
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    fireEvent.click(boton)
    expect(
      await screen.findByText(
        'Se descargó ESTADISTICA_MENSUAL_2026-12.pdf y quedó en el archivo.',
        {},
        ESPERA,
      ),
    ).toBeInTheDocument()
    const [mes, , destinatario] = simulado.generarCartaDeEstadistica.mock.calls[0]
    expect([mes, destinatario]).toEqual(['2026-12', 'Señores\nAerocivil Regional'])
    expect(simulado.descargarArchivo).toHaveBeenCalledWith(
      'ESTADISTICA_MENSUAL_2026-12.pdf',
      datos,
      'application/pdf',
    )
    expect(controlSimulado.filas('reportes_mensuales_archivos')).toMatchObject([
      { tipo: 'carta_estadistica', ruta: 'mensuales/2026-12/ESTADISTICA_MENSUAL_2026-12.pdf' },
    ])
    expect(controlSimulado.filas('reportes_mensuales')[0].estadisticas).toMatchObject({
      anioMes: '2026-12',
      vuelos: 1,
    })
  })

  it('si la carta falla, lo dice y no descarga', async () => {
    sembrar()
    simulado.generarCartaDeEstadistica.mockRejectedValue(new Error('Falla de prueba.'))
    renderizar()
    elegirMes('2026-12')
    const boton = await screen.findByRole('button', {
      name: 'Descargar carta de estadística (PDF)',
    })
    await waitFor(() => expect(boton).toBeEnabled(), ESPERA)
    fireEvent.click(boton)
    expect(await screen.findByText('Falla de prueba.', {}, ESPERA)).toBeInTheDocument()
    expect(simulado.descargarArchivo).not.toHaveBeenCalled()
  })

  it('archivo: «Ver» abre una pestaña con la URL temporal y «Descargar» la descarga', async () => {
    sembrar()
    const ruta = 'mensuales/2026-11/CONTROL.pdf'
    controlSimulado.sembrar('reportes_mensuales', [
      { id: 'r1', periodo: '2026-11-01', estadisticas: {}, estadisticas_generadas_en: null },
    ])
    controlSimulado.sembrar('reportes_mensuales_archivos', [
      {
        id: 'f1',
        reporte_id: 'r1',
        tipo: 'control_vuelos',
        nombre_archivo: 'CONTROL.pdf',
        ruta,
        generado_en: '2026-12-01T15:00:00Z',
      },
      {
        id: 'f2',
        reporte_id: 'r1',
        tipo: 'horas_tripulacion',
        nombre_archivo: 'HORAS.pdf',
        ruta: 'mensuales/2026-11/HORAS.pdf',
        generado_en: '2026-12-01T15:00:00Z',
      },
    ])
    controlSimulado.sembrarArchivos('reportes', [ruta])
    const ventana = { opener: {}, location: { href: '' }, close: vi.fn() }
    const abrir = vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window)
    const ir = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign: ir })
    try {
      renderizar()
      const archivo = await screen.findByRole(
        'region',
        { name: 'Reportes archivados por mes' },
        ESPERA,
      )
      expect(within(archivo).getByText('Noviembre de 2026')).toBeInTheDocument()
      fireEvent.click(within(archivo).getByRole('button', { name: 'Ver CONTROL.pdf' }))
      await waitFor(
        () =>
          expect(ventana.location.href).toBe(
            'https://simulado.test/reportes/mensuales/2026-11/CONTROL.pdf?expira=60',
          ),
        ESPERA,
      )
      expect(abrir).toHaveBeenCalledWith('', '_blank')
      expect(ventana.opener).toBeNull()
      fireEvent.click(within(archivo).getByRole('button', { name: 'Descargar CONTROL.pdf' }))
      await waitFor(
        () => expect(ir).toHaveBeenCalledWith(expect.stringContaining('&download=CONTROL.pdf')),
        ESPERA,
      )
      // Si el archivo ya no está en el bucket, la pestaña se cierra y se avisa.
      fireEvent.click(within(archivo).getByRole('button', { name: 'Ver HORAS.pdf' }))
      expect(await screen.findByText('El archivo ya no existe.', {}, ESPERA)).toBeInTheDocument()
      expect(ventana.close).toHaveBeenCalled()
    } finally {
      abrir.mockRestore()
      vi.unstubAllGlobals()
    }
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

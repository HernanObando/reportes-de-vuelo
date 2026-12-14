import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import {
  COLUMNAS_DE_HORAS,
  type Bitacora,
  type HorasDeBitacora,
  type PeriodoDeBitacora,
} from '@/domain/bitacora'
import { formatearDuracion } from '@/domain/tiempos'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import {
  controlSimulado,
  errorPostgrest,
  type FilaSimulada,
  type RolPrueba,
} from '@/test/supabaseSimulado'
import {
  AVISO_SIN_HORAS_PREVIAS_DIRECCION,
  AVISO_SIN_HORAS_PREVIAS_PILOTO,
} from './BitacoraDelPiloto'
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
    hora_apagado: '09:20:00',
    referencia_horaria: 'COL',
    tiempo_total_min: 80,
    tiempo_instrumentos_min: 0,
    ...extra,
  }
}

const VUELOS: FilaSimulada[] = [
  // En la fecha de la última bitácora (25 de noviembre): no se suma, ya está en ella.
  vuelo('v-0', '2026-11-25'),
  // Después de esa fecha y antes del periodo: va al TOTAL ANTERIOR.
  vuelo('v-1', '2026-11-28'),
  // Diciembre 10: ida y vuelta (etapas encadenadas); la vuelta de 17:20 a 18:50 con 00:20 de
  // instrumentos, reportada en UTC (22:20–23:50 Z). Dos tipos de vuelo distintos (Ferry, Survey)
  // para que OBSERVACIONES muestre «Ferry / Survey» (decisión de Darío, 12-dic-2026).
  vuelo('v-2', '2026-12-10', { tipo_vuelo: 'ferry' }),
  vuelo('v-3', '2026-12-10', {
    origen: 'SKPE',
    destino: 'SKGY',
    hora_encendido: '22:20:00',
    hora_apagado: '23:50:00',
    referencia_horaria: 'UTC',
    tiempo_total_min: 90,
    tiempo_instrumentos_min: 20,
    tipo_vuelo: 'survey',
  }),
  // En el Caravan (sin marca), como copiloto, con 00:20 de instrumentos.
  vuelo('v-4', '2026-12-12', {
    piloto_id: 't-beto',
    copiloto_id: 't-ana',
    aeronave_id: 'av-901',
    tiempo_instrumentos_min: 20,
  }),
  // Por verificar: instrumentos mayores que el tiempo total.
  vuelo('v-6', '2026-12-14', { tiempo_instrumentos_min: 90 }),
  // Prueba Piloto en diciembre.
  vuelo('v-5', '2026-12-15', { piloto_id: 't-piloto' }),
]

const SESIONES: FilaSimulada[] = [
  {
    id: 's-1',
    tripulante_id: 't-ana',
    fecha: '2026-12-11',
    equipo: 'Simulador estático IFR',
    tiempo_min: 120,
  },
  // Antes del periodo, después de la última bitácora: TOTAL ANTERIOR del simulador.
  { id: 's-0', tripulante_id: 't-ana', fecha: '2026-11-27', equipo: 'PA31', tiempo_min: 30 },
]
/** Fila de horas_previas_tripulante: todas las columnas en 0 salvo las indicadas. */
function filaPrevias(id: string, tripulanteId: string, fechaCorte: string, extra: FilaSimulada) {
  return {
    id,
    tripulante_id: tripulanteId,
    fecha_corte: fechaCorte,
    ...Object.fromEntries(
      [
        'copiloto_dia_min',
        'copiloto_noche_min',
        'copiloto_instrumentos_min',
        'autonomo_dia_min',
        'autonomo_noche_min',
        'autonomo_instrumentos_min',
        'simulador_min',
        'escuela_doble_comando_min',
        'escuela_solo_min',
        'escuela_noche_min',
        'escuela_instrumentos_sim_min',
        'tiempo_total_min',
      ].map((c) => [c, 0]),
    ),
    ...extra,
  }
}

function sembrar(otrasPrevias: FilaSimulada[] = [], otrosVuelos: FilaSimulada[] = []) {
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
  controlSimulado.sembrar('vuelos', [...VUELOS, ...otrosVuelos])
  controlSimulado.sembrar('sesiones_simulador', SESIONES)
  controlSimulado.sembrar('horas_previas_tripulante', [
    filaPrevias('hp-1', 't-ana', '2026-11-25', {
      autonomo_dia_min: 6000,
      tiempo_total_min: 75_000,
    }),
    ...otrasPrevias,
  ])
}

function renderizar(
  ruta: string,
  rol: RolPrueba = 'director',
  otrasPrevias: FilaSimulada[] = [],
  otrosVuelos: FilaSimulada[] = [],
) {
  sembrar(otrasPrevias, otrosVuelos)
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

/** Lo que recibió el generador del Excel en la última descarga. */
function libroGenerado() {
  const [, datos] = simulado.generarLibroBitacora.mock.calls.at(-1) as unknown as [
    ArrayBuffer,
    { piloto: string; periodo: PeriodoDeBitacora; bitacora: Bitacora },
  ]
  return datos
}

/** thead, tbody y tfoot de la hoja que se ve. */
const grupos = (region: HTMLElement) => within(region).getAllByRole('rowgroup')
/** Renglones de datos de la hoja (sin encabezado ni totales). */
const filas = (region: HTMLElement) => within(grupos(region)[1]).getAllByRole('row')
/** Fila TOTAL, TOTAL ANTERIOR o GRAN TOTAL de la hoja. */
const filaDeTotal = (region: HTMLElement, titulo: string) =>
  within(grupos(region)[2]).getByRole('rowheader', { name: titulo }).closest('tr') as HTMLElement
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
  it('encabezado de dos filas agrupado como la plantilla', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    const tabla = await elegirDiciembre()
    const [arriba, abajo] = within(grupos(tabla)[0]).getAllByRole('row')
    expect(
      within(arriba)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual([
      'Fecha',
      'Características del avión',
      'Etapas',
      'Observaciones',
      'Simulador',
      'Escuela de entrenamiento',
      'Copiloto',
      'Autónomo',
      'Tiempo total',
    ])
    expect(
      within(abajo)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual([
      'Marca',
      'Clase',
      'Tipo',
      'Matrícula',
      'Marca motor',
      'H.P.',
      'Entrenador',
      'Doble com. día',
      'Solo',
      'Noche',
      'Instrum. sim',
      'Día',
      'Noche',
      'Instrum',
      'Día',
      'Noche',
      'Instrum',
    ])
  })

  it('el director ve un renglón por fecha y aeronave y uno por sesión de simulador', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    const tabla = await elegirDiciembre()
    const [dia10, dia11, dia12, ...resto] = filas(tabla).map(textos)
    expect(resto).toEqual([])
    const vacias = (n: number) => Array<string>(n).fill('')
    // Fecha · Marca, Clase, Tipo, Matrícula, Marca motor, H.P. · Etapas · Observaciones.
    expect(dia10.slice(0, 9)).toEqual([
      '10/12/2026',
      'Piper',
      'Bimo',
      'PA31',
      'HK900',
      '',
      '350',
      'SKGY - SKPE - SKGY',
      'Ferry / Survey',
    ])
    // Simulador y escuela vacíos, copiloto vacío; autónomo: Día 80 + 20, Noche 50, Instrum 20.
    expect(dia10.slice(9)).toEqual([...vacias(8), '01:40', '00:50', '00:20', '02:50'])
    // La sesión de simulador: «-» en el avión, su descripción en Etapas, siempre «Simulador» en
    // Observaciones y el tiempo en Entrenador y nada más (no suma en el tiempo total).
    expect(dia11).toEqual([
      '11/12/2026',
      ...Array<string>(6).fill('-'),
      'Simulador estático IFR',
      'Simulador',
      '02:00',
      ...vacias(11),
    ])
    // Como copiloto (Caravan sin marca): Día = total − instrumentos.
    expect(dia12.slice(0, 9)).toEqual([
      '12/12/2026',
      '',
      'Mono',
      'C208',
      'HK901',
      '',
      '',
      'SKGY - SKPE',
      '-',
    ])
    expect(dia12.slice(9)).toEqual([...vacias(5), '01:00', '', '00:20', '', '', '', '01:20'])
  })

  it('TOTAL, TOTAL ANTERIOR y GRAN TOTAL al final de la hoja, iguales a los del Excel', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    const tabla = await elegirDiciembre()
    expect(screen.queryByRole('region', { name: 'Totales de la bitácora' })).not.toBeInTheDocument()
    // Simulador es la primera columna de horas y Tiempo total la última.
    const total = textos(filaDeTotal(tabla, 'TOTAL'))
    const anterior = textos(filaDeTotal(tabla, 'TOTAL ANTERIOR'))
    const gran = textos(filaDeTotal(tabla, 'GRAN TOTAL'))
    // Total 170 + 80 (el por verificar no cuenta); anterior 75 000 + 80 (28 de noviembre).
    expect([total.at(-1), anterior.at(-1), gran.at(-1)]).toEqual(['04:10', '1251:20', '1255:30'])
    expect([total[0], anterior[0], gran[0]]).toEqual(['02:00', '00:30', '02:30'])
    // Los totales siempre se escriben (00:00 incluido), como en el Excel.
    expect(total[1]).toBe('00:00')

    fireEvent.click(screen.getByRole('button', { name: 'Descargar bitácora (Excel)' }))
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled())
    const [hoja] = libroGenerado().bitacora.hojas
    const enElExcel = (h: HorasDeBitacora) => COLUMNAS_DE_HORAS.map((c) => formatearDuracion(h[c]))
    expect(total).toEqual(enElExcel(hoja.total))
    expect(anterior).toEqual(enElExcel(hoja.totalAnterior))
    expect(gran).toEqual(enElExcel(hoja.granTotal))
  })

  it('con más de 11 renglones pagina por hojas («Hoja 1 de 2») con los totales de cada hoja', async () => {
    const mas = Array.from({ length: 10 }, (_, i) => vuelo(`v-x${i}`, `2026-12-${16 + i}`))
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20', 'director', [], mas)
    const tabla = await elegirDiciembre()
    expect(screen.getByText('Hoja 1 de 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    expect(filas(tabla)).toHaveLength(11)
    const granTotal1 = textos(filaDeTotal(tabla, 'GRAN TOTAL'))

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByText('Hoja 2 de 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
    // 13 renglones: 2 en la segunda hoja; su TOTAL ANTERIOR es el GRAN TOTAL de la primera.
    expect(filas(tabla)).toHaveLength(2)
    expect(textos(filaDeTotal(tabla, 'TOTAL ANTERIOR'))).toEqual(granTotal1)

    fireEvent.click(screen.getByRole('button', { name: 'Descargar bitácora (Excel)' }))
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled())
    const segunda = libroGenerado().bitacora.hojas[1]
    expect(textos(filaDeTotal(tabla, 'GRAN TOTAL'))).toEqual(
      COLUMNAS_DE_HORAS.map((c) => formatearDuracion(segunda.granTotal[c])),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(screen.getByText('Hoja 1 de 2')).toBeInTheDocument()
    // Otro periodo: vuelve a la primera hoja.
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
    fireEvent.change(screen.getByLabelText('Mes de la bitácora'), { target: { value: '2026-11' } })
    expect(await screen.findByText('Hoja 1 de 1')).toBeInTheDocument()
  })

  it('avisa los vuelos por verificar (enlace al historial) y las aeronaves sin marca', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    await elegirDiciembre()
    const aviso = screen.getByRole('alert')
    expect(aviso).toHaveTextContent('Vuelos por verificar (1)')
    expect(
      within(aviso).getByRole('link', { name: '14/12/2026 · HK900 · SKGY - SKPE' }),
    ).toHaveAttribute('href', '/historial/v-6')
    expect(aviso).toHaveTextContent('Instrumentos (01:30) mayor que el tiempo total (01:20).')
    expect(screen.getByText(/Aeronaves sin marca, clase o tipo: HK901/)).toBeInTheDocument()
  })

  it('«Descargar bitácora (Excel)» genera el libro con la plantilla y lo descarga', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    await elegirDiciembre()
    fireEvent.click(screen.getByRole('button', { name: 'Descargar bitácora (Excel)' }))
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled())
    const [, datos] = simulado.generarLibroBitacora.mock.calls[0] as unknown as [
      ArrayBuffer,
      { piloto: string; periodo: PeriodoDeBitacora; bitacora: Bitacora },
    ]
    expect(datos.piloto).toBe('Ana Rojas')
    expect(datos.periodo).toEqual({ tipo: 'mes', anioMes: '2026-12' })
    expect(datos.bitacora.renglones).toHaveLength(3)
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
    fireEvent.click(screen.getByRole('button', { name: 'Descargar bitácora (Excel)' }))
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
    expect(screen.getByRole('button', { name: 'Descargar bitácora (Excel)' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-10' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-11' } })
    const tabla = await screen.findByRole('region', {
      name: 'Bitácora de Ana Rojas, 10/12/2026 a 11/12/2026',
    })
    expect(filas(tabla)).toHaveLength(2)
  })

  it('si fallan las horas de la última bitácora muestra el error', async () => {
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    controlSimulado.fallar('horas_previas_tripulante', 'select', errorPostgrest('42501'))
    expect(await screen.findByText('No tienes permiso para hacer esta acción.')).toBeInTheDocument()
  })

  it('el piloto ve solo su bitácora, sin elegir tripulante, y sin vuelos lo dice', async () => {
    renderizar('/horas?fecha=2026-12-20', 'piloto')
    const tabla = await elegirDiciembre()
    expect(tabla).toHaveAccessibleName('Bitácora de Prueba Piloto, diciembre de 2026')
    expect(screen.queryByLabelText('Tripulante')).not.toBeInTheDocument()
    const [unico, ...resto] = filas(tabla).map(textos)
    expect(resto).toEqual([])
    expect([unico[0], unico[4], unico[7]]).toEqual(['15/12/2026', 'HK900', 'SKGY - SKPE'])
    fireEvent.change(screen.getByLabelText('Mes de la bitácora'), { target: { value: '2026-10' } })
    expect(await screen.findByText('Sin vuelos ni simulador en el periodo.')).toBeInTheDocument()
  })

  it('el piloto ve primero su bitácora y su botón, antes del panel de horas', async () => {
    renderizar('/horas?fecha=2026-12-20', 'piloto')
    const boton = await screen.findByRole('button', { name: 'Descargar bitácora (Excel)' })
    const tarjetas = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(tarjetas[0]).toBe('Bitácora de horas')
    expect(boton).toBeVisible()
  })

  it('el piloto descarga solo su bitácora; sin horas de la última bitácora, TOTAL ANTERIOR en 0 y lo avisa', async () => {
    renderizar('/horas?fecha=2026-12-20', 'piloto')
    await elegirDiciembre()
    expect(screen.getByRole('status')).toHaveTextContent(AVISO_SIN_HORAS_PREVIAS_PILOTO)
    fireEvent.click(screen.getByRole('button', { name: 'Descargar bitácora (Excel)' }))
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled())
    const { piloto, bitacora } = libroGenerado()
    expect(piloto).toBe('Prueba Piloto')
    // Solo su vuelo del 15 de diciembre; nada de Ana ni de Beto.
    expect(
      bitacora.renglones.flatMap((r) => (r.tipo === 'vuelo' ? r.vueloIds : [r.sesionId])),
    ).toEqual(['v-5'])
    expect(Object.values(bitacora.hojas[0].totalAnterior).every((m) => m === 0)).toBe(true)
    expect(simulado.descargarArchivo).toHaveBeenCalledWith(
      'BITACORA_HORAS_Prueba_Piloto_2026-12.xlsx',
      expect.any(Uint8Array),
      expect.stringContaining('spreadsheetml'),
    )
  })

  it('el piloto con horas de la última bitácora al 30/11: TOTAL ANTERIOR de la primera hoja = esas horas', async () => {
    renderizar('/horas?fecha=2026-12-20', 'piloto', [
      filaPrevias('hp-2', 't-piloto', '2026-11-30', {
        simulador_min: 600,
        escuela_doble_comando_min: 3000,
        escuela_solo_min: 1200,
        escuela_noche_min: 300,
        escuela_instrumentos_sim_min: 600,
        copiloto_dia_min: 24_000,
        copiloto_noche_min: 3000,
        copiloto_instrumentos_min: 1800,
        autonomo_dia_min: 36_000,
        autonomo_noche_min: 4200,
        autonomo_instrumentos_min: 2400,
        tiempo_total_min: 76_500,
      }),
    ])
    const tabla = await elegirDiciembre()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(textos(filaDeTotal(tabla, 'TOTAL')).at(-1)).toBe('01:20')
    expect(textos(filaDeTotal(tabla, 'TOTAL ANTERIOR')).at(-1)).toBe('1275:00')
    expect(textos(filaDeTotal(tabla, 'GRAN TOTAL')).at(-1)).toBe('1276:20')
    fireEvent.click(screen.getByRole('button', { name: 'Descargar bitácora (Excel)' }))
    await waitFor(() => expect(simulado.descargarArchivo).toHaveBeenCalled())
    expect(libroGenerado().bitacora.hojas[0].totalAnterior).toEqual({
      simulador: 600,
      escuelaDobleComando: 3000,
      escuelaSolo: 1200,
      escuelaNoche: 300,
      escuelaInstrumentosSim: 600,
      copilotoDia: 24_000,
      copilotoNoche: 3000,
      copilotoInstrumentos: 1800,
      autonomoDia: 36_000,
      autonomoNoche: 4200,
      autonomoInstrumentos: 2400,
      tiempoTotal: 76_500,
    })
  })

  it('el director ve el aviso cuando el tripulante no tiene horas de la última bitácora', async () => {
    renderizar('/horas?tripulante=t-beto&fecha=2026-12-20')
    expect(await screen.findByText(AVISO_SIN_HORAS_PREVIAS_DIRECCION)).toBeInTheDocument()
  })
})

describe('Horas: bitácora con vuelos externos (Fase 9.3b)', () => {
  it('cada vuelo externo en su propio renglón, en orden con los de la compañía', async () => {
    // Ana, 10 de diciembre: un vuelo externo de entrenamiento de 05:00 a 06:30 COL, antes del
    // renglón del HK900 (que empieza a las 08:00).
    controlSimulado.sembrar('vuelos_externos', [
      {
        id: 'ext-1',
        tripulante_id: 't-ana',
        fecha: '2026-12-10',
        aeronave_marca: 'Cessna',
        aeronave_clase: 'Mono',
        aeronave_tipo: 'C208',
        matricula: 'N123AB',
        aeronave_motor: 'PT6A',
        aeronave_hp: 675,
        origen: 'SKBO',
        destino: 'SKRG',
        compania: 'Aerotaxi del Sur',
        cargo: 'entrenamiento',
        referencia_horaria: 'COL',
        hora_encendido: '05:00:00',
        hora_apagado: '06:30:00',
        tiempo_total_min: 90,
        tiempo_instrumentos_min: null,
      },
    ])
    renderizar('/horas?tripulante=t-ana&fecha=2026-12-20')
    const tabla = await elegirDiciembre()
    const [externo, dia10] = filas(tabla).map(textos)
    const vacias = (n: number) => Array<string>(n).fill('')
    // Entrenamiento → ESCUELA: Día 00:30 en Doble com. día y Noche 01:00 (05:00–06:00).
    expect(externo).toEqual([
      '10/12/2026',
      'Cessna',
      'Mono',
      'C208',
      'N123AB',
      'PT6A',
      '675',
      'SKBO - SKRG',
      'Vuelo externo – Aerotaxi del Sur',
      '',
      '00:30',
      '',
      '01:00',
      ...vacias(7),
      '01:30',
    ])
    // El renglón del HK900 no cambia: el externo no se une con él.
    expect(dia10.slice(4, 9)).toEqual(['HK900', '', '350', 'SKGY - SKPE - SKGY', 'Ferry / Survey'])
    // Tiempo total del mes: 01:30 (externo) + 02:50 (HK900) + 01:20 (HK901); el simulador no suma.
    expect(textos(filaDeTotal(tabla, 'TOTAL')).at(-1)).toBe('05:40')
  })
})

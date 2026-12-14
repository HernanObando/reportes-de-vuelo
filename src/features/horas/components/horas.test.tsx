import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { calcularControlHoras } from '@/domain/controlHoras'
import type { HorasImportadasDia } from '@/domain/horas'
import { PERIODOS } from '@/domain/limites'
import { calcularPanelHoras, type VueloParaPanel } from '@/domain/panelHoras'
import { formatearDuracion } from '@/domain/tiempos'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import {
  controlSimulado,
  errorPostgrest,
  type FilaSimulada,
  type RolPrueba,
} from '@/test/supabaseSimulado'
import { ControlHorasPage } from './ControlHorasPage'
import { HorasPage } from './HorasPage'
import { textoEstado, textoNivel, textoUso } from './formato'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const REF = '2026-05-20'

function fila(
  id: string,
  fecha: string,
  pilotoId: string,
  total: number,
  extra: FilaSimulada = {},
): FilaSimulada {
  return {
    id,
    fecha,
    piloto_id: pilotoId,
    copiloto_id: null,
    aeronave_id: 'av-900',
    tiempo_total_min: total,
    tiempo_vuelo_min: total - 30,
    ...extra,
  }
}

const VUELOS: FilaSimulada[] = [
  // Ana: 10 h el 20 de mayo (pasa de 9 h) con Beto de copiloto; 50 h el 2 de mayo.
  fila('v-1', '2026-05-20', 't-ana', 600, { copiloto_id: 't-beto' }),
  fila('v-2', '2026-05-02', 't-ana', 3000, { aeronave_id: 'av-901' }),
  // Prueba Piloto: 2 h en mayo y 216 h y 40 min en marzo.
  fila('v-3', '2026-05-20', 't-piloto', 120),
  fila('v-4', '2026-03-10', 't-piloto', 13000),
]

const IMPORTADAS: FilaSimulada[] = [
  // Mayo tiene vuelos de Prueba Piloto: estas horas NO cuentan (regla fh).
  { id: 'h-1', tripulante_id: 't-piloto', fecha: '2026-05-05', minutos: 500 },
  // Febrero no tiene vuelos: cuentan en el año, no en el trimestre (marzo a mayo).
  { id: 'h-2', tripulante_id: 't-piloto', fecha: '2026-02-10', minutos: 300 },
  // Beto no tiene vuelos en abril: cuentan en el trimestre.
  { id: 'h-3', tripulante_id: 't-beto', fecha: '2026-04-01', minutos: 200 },
]

const aVuelo = (f: FilaSimulada): VueloParaPanel => ({
  fecha: f.fecha as string,
  pilotoId: f.piloto_id as string,
  copilotoId: f.copiloto_id as string | null,
  aeronaveId: f.aeronave_id as string,
  tiempoTotalMin: f.tiempo_total_min as number,
  tiempoVueloMin: f.tiempo_vuelo_min as number,
})
const aImportada = (f: FilaSimulada): HorasImportadasDia => ({
  tripulanteId: f.tripulante_id as string,
  fecha: f.fecha as string,
  minutos: f.minutos as number,
})
const vuelosDominio = () => VUELOS.map(aVuelo)
const importadasDominio = () => IMPORTADAS.map(aImportada)

function sembrar(vuelos: FilaSimulada[] = VUELOS) {
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-piloto', nombre: 'Prueba Piloto', cargo: 'piloto', activo: true },
    { id: 't-ana', nombre: 'Ana Rojas', cargo: 'piloto', activo: true },
    { id: 't-beto', nombre: 'Beto Díaz', cargo: 'copiloto', activo: true },
    { id: 't-oscar', nombre: 'Oscar Operador', cargo: 'operador', activo: true },
    { id: 't-viejo', nombre: 'Víctor Retirado', cargo: 'piloto', activo: false },
  ])
  controlSimulado.sembrar('aeronaves', [
    {
      id: 'av-900',
      matricula: 'HK900',
      modelo: null,
      intervalo_servicio_min: 6000,
      horas_iniciales_min: 0,
      servicio_base_min: 0,
      activa: true,
    },
    {
      id: 'av-901',
      matricula: 'HK901',
      modelo: null,
      intervalo_servicio_min: 6000,
      horas_iniciales_min: 0,
      servicio_base_min: 0,
      activa: true,
    },
  ])
  controlSimulado.sembrar('vuelos', vuelos)
  controlSimulado.sembrar('horas_importadas', IMPORTADAS)
}

function renderizar(ruta: string, rol: RolPrueba = 'director', cambiosPerfil = {}) {
  sembrar()
  controlSimulado.conSesion(rol, cambiosPerfil)
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <Outlet />,
        children: [
          { path: 'horas', element: <HorasPage /> },
          { path: 'direccion/horas', element: <ControlHorasPage /> },
        ],
      },
    ],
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
  return router
}

const metros = () =>
  within(screen.getByRole('list', { name: 'Horas por periodo' })).getAllByRole('listitem')
const filasControl = () =>
  within(screen.getByRole('region', { name: 'Horas por tripulante' }))
    .getAllByRole('row')
    .slice(1)
const nombresControl = () =>
  filasControl().map((f) => within(f).getAllByRole('rowheader')[0].textContent)

beforeEach(() => controlSimulado.reiniciar())

describe('Horas: panel de un tripulante', () => {
  it('el director elige entre pilotos y copilotos activos (sin operadores ni inactivos)', async () => {
    renderizar(`/horas?fecha=${REF}`)
    const selector = await screen.findByLabelText('Tripulante')
    const opciones = within(selector)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(opciones).toEqual(['Ana Rojas', 'Beto Díaz', 'Prueba Piloto'])
    expect(await screen.findByRole('region', { name: 'Horas de Ana Rojas' })).toBeInTheDocument()
  })

  it('las cifras de cada periodo son las de src/domain, con límite, barra y estado en texto', async () => {
    renderizar(`/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas de Ana Rojas' })
    const esperado = calcularPanelHoras('t-ana', vuelosDominio(), importadasDominio(), REF)
    const items = metros()
    expect(items).toHaveLength(5)
    PERIODOS.forEach((periodo, i) => {
      const e = esperado.evaluaciones[i]
      expect(items[i]).toHaveTextContent(
        `${formatearDuracion(e.usadoMin)} · Límite: ${e.limiteMin / 60} h`,
      )
      expect(items[i]).toHaveTextContent(textoEstado(e))
      expect(within(items[i]).getByRole('progressbar')).toHaveAttribute(
        'aria-valuetext',
        textoUso(e),
      )
      expect(periodo).toBe(e.periodo)
    })
    // Valores concretos, escritos a mano (no calculados por el mismo código).
    expect(items[0]).toHaveTextContent('10:00 · Límite: 9 h')
    expect(items[0]).toHaveTextContent('Límite excedido por 01:00')
    expect(items[1]).toHaveTextContent('10:00 · Límite: 50 h')
    expect(items[2]).toHaveTextContent('60:00 · Límite: 90 h')
    expect(items[2]).toHaveTextContent('Atención: 66 % del límite')
    expect(items[3]).toHaveTextContent('60:00 · Límite: 270 h')
    expect(items[3]).toHaveTextContent('Normal: disponible 210:00')
    expect(items[4]).toHaveTextContent('60:00 · Límite: 1000 h')
  })

  it('muestra el nivel de fatiga general (el límite más exigido)', async () => {
    renderizar(`/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas de Ana Rojas' })
    const esperado = calcularPanelHoras('t-ana', vuelosDominio(), importadasDominio(), REF)
    expect(screen.getByText(textoNivel(esperado.nivel))).toBeInTheDocument()
    expect(screen.getByText('Rojo · Día 111 %')).toBeInTheDocument()
  })

  it('historial del año: 12 meses, total anual y días sobre 9 h', async () => {
    renderizar(`/horas?fecha=${REF}`)
    const tabla = await screen.findByRole('region', { name: 'Horas por mes de 2026' })
    const filas = within(tabla).getAllByRole('row').slice(1)
    expect(filas).toHaveLength(13)
    // Trimestre móvil (el mes y los dos anteriores): marzo a mayo de Ana = 60:00; enero y febrero, 00:00.
    expect(within(filas[4]).getAllByRole('progressbar')).toHaveLength(2)
    expect(
      within(filas[4]).getByRole('progressbar', { name: 'Trimestre que termina en Mayo 2026' }),
    ).toHaveAttribute('aria-valuetext', '60:00 de 270:00 h (22 %)')
    expect(
      within(filas[5]).getByRole('progressbar', { name: 'Trimestre que termina en Junio 2026' }),
    ).toHaveAttribute('aria-valuetext', '60:00 de 270:00 h (22 %)')
    expect(
      within(filas[7]).getByRole('progressbar', { name: 'Trimestre que termina en Agosto 2026' }),
    ).toHaveAttribute('aria-valuetext', '00:00 de 270:00 h (0 %)')
    expect(filas[4]).toHaveTextContent('Mayo')
    expect(filas[4]).toHaveTextContent('60:00')
    expect(within(filas[4]).getByRole('progressbar', { name: 'Mayo 2026' })).toBeInTheDocument()
    expect(filas[0]).toHaveTextContent('00:00')
    expect(filas[12]).toHaveTextContent('Total del año')
    expect(filas[12]).toHaveTextContent('60:00')
    expect(screen.getByRole('heading', { name: 'Días de Mayo sobre 9 h' })).toBeInTheDocument()
    // El 2 de mayo (50 h en un día) y el 20 (10 h) pasaron de 9 h; ningún otro día vuela.
    expect(screen.getByText('02/05/2026: 50:00 h (límite 9 h)')).toBeInTheDocument()
    expect(screen.getByText('20/05/2026: 10:00 h (límite 9 h)')).toBeInTheDocument()
    expect(screen.getAllByText(/\(límite 9 h\)/)).toHaveLength(2)
  })

  it('tiempo por aeronave: total y de vuelo por periodo', async () => {
    renderizar(`/horas?fecha=${REF}`)
    const tabla = await screen.findByRole('region', { name: 'Tiempo volado por aeronave' })
    // Ana en mayo: HK901 50:00 (vuelo 49:30) y HK900 10:00 (vuelo 09:30).
    const filas = () => within(tabla).getAllByRole('row').slice(1)
    expect(filas()[0]).toHaveTextContent('HK901')
    expect(filas()[0]).toHaveTextContent('50:00')
    expect(filas()[0]).toHaveTextContent('49:30')
    expect(filas()[1]).toHaveTextContent('HK900')
    expect(filas()[2]).toHaveTextContent('Total')
    expect(filas()[2]).toHaveTextContent('60:00')
    expect(filas()[2]).toHaveTextContent('59:00')
    fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: 'dia' } })
    expect(filas()).toHaveLength(2)
    expect(filas()[0]).toHaveTextContent('HK900')
    expect(filas()[0]).toHaveTextContent('10:00')
  })

  it('un periodo sin vuelos lo dice', async () => {
    renderizar(`/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Tiempo volado por aeronave' })
    fireEvent.change(screen.getByLabelText('Fecha de referencia'), {
      target: { value: '2026-05-21' },
    })
    fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: 'dia' } })
    expect(await screen.findByText('Sin vuelos en este periodo')).toBeInTheDocument()
  })
})

describe('Horas: fecha de referencia', () => {
  it('por defecto es hoy y cambiarla recalcula', async () => {
    renderizar('/horas')
    const campo = (await screen.findByLabelText('Fecha de referencia')) as HTMLInputElement
    expect(campo.value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    fireEvent.change(campo, { target: { value: '2026-05-02' } })
    await waitFor(() => expect(metros()[0]).toHaveTextContent('50:00 · Límite: 9 h'))
    expect(metros()[0]).toHaveTextContent('Límite excedido por 41:00')
    fireEvent.change(campo, { target: { value: '2026-05-20' } })
    await waitFor(() => expect(metros()[0]).toHaveTextContent('10:00 · Límite: 9 h'))
  })

  it('al pasar a otro año consulta ese año y recalcula', async () => {
    renderizar(`/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas de Ana Rojas' })
    fireEvent.change(screen.getByLabelText('Fecha de referencia'), {
      target: { value: '2027-01-10' },
    })
    expect(await screen.findByRole('region', { name: 'Horas por mes de 2027' })).toBeInTheDocument()
    expect(metros()[4]).toHaveTextContent('00:00 · Límite: 1000 h')
    expect(metros()[3]).toHaveTextContent('Normal: disponible 270:00')
  })

  it('una fecha vacía o inválida avisa y no muestra cifras', async () => {
    renderizar(`/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas de Ana Rojas' })
    fireEvent.change(screen.getByLabelText('Fecha de referencia'), { target: { value: '' } })
    expect(screen.getByText('Escribe una fecha válida.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Horas de Ana Rojas' })).not.toBeInTheDocument()
  })
})

describe('Horas: horas importadas (regla fh)', () => {
  it('no cuentan en un mes con vuelos y sí en los meses sin vuelos', async () => {
    renderizar(`/horas?fecha=${REF}&tripulante=t-piloto`)
    await screen.findByRole('region', { name: 'Horas de Prueba Piloto' })
    const esperado = calcularPanelHoras('t-piloto', vuelosDominio(), importadasDominio(), REF)
    // Mayo: 120 min de vuelo; las 500 importadas de mayo no suman.
    expect(esperado.acumulados.mes).toBe(120)
    expect(metros()[2]).toHaveTextContent('02:00 · Límite: 90 h')
    // Trimestre (marzo a mayo): 120 + 13000; las 300 de febrero quedan fuera.
    expect(metros()[3]).toHaveTextContent('218:40 · Límite: 270 h')
    // Año: 120 + 13000 + 300 de febrero.
    expect(metros()[4]).toHaveTextContent('223:40 · Límite: 1000 h')
  })

  it('aparecen en el tiempo por aeronave como fila sin aeronave', async () => {
    renderizar(`/horas?fecha=${REF}&tripulante=t-beto`)
    await screen.findByRole('region', { name: 'Horas de Beto Díaz' })
    fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: 'trimestre' } })
    const tabla = screen.getByRole('region', { name: 'Tiempo volado por aeronave' })
    const importadas = within(tabla).getByRole('row', { name: /Importadas de Excel/ })
    expect(importadas).toHaveTextContent('03:20')
    expect(importadas).toHaveTextContent('—')
    // Beto: 10:00 de mayo (copiloto) + 03:20 importadas de abril.
    expect(within(tabla).getByRole('row', { name: /Total/ })).toHaveTextContent('13:20')
  })
})

describe('Horas: permisos en pantalla', () => {
  it('el piloto ve solo sus horas: sin selector ni control de todos', async () => {
    renderizar(`/horas?fecha=${REF}`, 'piloto')
    expect(await screen.findByRole('region', { name: /^Horas de / })).toBeInTheDocument()
    expect(screen.queryByLabelText('Tripulante')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ver control de todos' })).not.toBeInTheDocument()
    expect(screen.queryByText('Ana Rojas')).not.toBeInTheDocument()
    expect(metros()[0]).toHaveTextContent('02:00 · Límite: 9 h')
  })

  it('el piloto no puede ver a otro cambiando la dirección', async () => {
    renderizar(`/horas?fecha=${REF}&tripulante=t-ana`, 'piloto')
    expect(
      await screen.findByRole('region', { name: 'Horas de Prueba Piloto' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Horas de Ana Rojas' })).not.toBeInTheDocument()
    expect(metros()[0]).toHaveTextContent('02:00 · Límite: 9 h')
  })

  it('un piloto sin tripulante vinculado lo dice y no calcula nada', async () => {
    renderizar(`/horas?fecha=${REF}`, 'piloto', { tripulante_id: null })
    expect(
      await screen.findByText('Tu usuario no está vinculado a un tripulante'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Horas por periodo' })).not.toBeInTheDocument()
  })

  it('el admin también elige tripulante', async () => {
    renderizar(`/horas?fecha=${REF}`, 'admin')
    expect(await screen.findByLabelText('Tripulante')).toBeInTheDocument()
  })
})

describe('Horas: errores', () => {
  it('si falla la consulta de vuelos muestra el error con Reintentar', async () => {
    controlSimulado.fallar('vuelos', 'select', errorPostgrest('08006', 'connection failure'))
    renderizar(`/horas?fecha=${REF}`)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })
})

describe('Control de horas', () => {
  it('lista a todos los pilotos y copilotos activos con las cifras de src/domain', async () => {
    renderizar(`/direccion/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas por tripulante' })
    const esperado = calcularControlHoras(
      [
        { id: 't-piloto', nombre: 'Prueba Piloto' },
        { id: 't-ana', nombre: 'Ana Rojas' },
        { id: 't-beto', nombre: 'Beto Díaz' },
      ],
      vuelosDominio(),
      importadasDominio(),
      REF,
    )
    expect(filasControl()).toHaveLength(3)
    for (const f of esperado) {
      const fila = filasControl().find((x) => x.textContent?.includes(f.nombre))
      expect(fila).toBeDefined()
      const celdas = within(fila as HTMLElement).getAllByRole('cell')
      PERIODOS.forEach((p, i) => {
        expect(celdas[i]).toHaveTextContent(formatearDuracion(f.acumulados[p]))
        expect(celdas[i]).toHaveAttribute('data-estado', f.evaluaciones[i].estado)
      })
      expect(celdas[5]).toHaveTextContent(textoNivel(f.nivel))
    }
    expect(screen.queryByText('Oscar Operador')).not.toBeInTheDocument()
    expect(screen.queryByText('Víctor Retirado')).not.toBeInTheDocument()
  })

  it('resalta en rojo y ámbar con el estado escrito, y ordena primero lo más grave', async () => {
    renderizar(`/direccion/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas por tripulante' })
    // Ana y Beto pasaron las 9 h del día (rojo, empatan: por nombre); Prueba Piloto está al 80 % del trimestre (80,99 %) (ámbar).
    expect(nombresControl()).toEqual(['Ana Rojas', 'Beto Díaz', 'Prueba Piloto'])
    const [ana, beto, piloto] = filasControl()
    expect(ana).toHaveAttribute('data-estado', 'rojo')
    expect(ana).toHaveTextContent('Rojo · Día 111 %')
    expect(beto).toHaveAttribute('data-estado', 'rojo')
    expect(piloto).toHaveAttribute('data-estado', 'ambar')
    expect(piloto).toHaveTextContent('Ámbar · Trimestre 80 %')
  })

  it('se ordena por columna, de mayor a menor y al revés', async () => {
    renderizar(`/direccion/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas por tripulante' })
    const encabezado = (nombre: string) =>
      screen.getByRole('columnheader', { name: new RegExp(nombre) })
    fireEvent.click(within(encabezado('Mes')).getByRole('button'))
    expect(encabezado('Mes')).toHaveAttribute('aria-sort', 'descending')
    expect(nombresControl()).toEqual(['Ana Rojas', 'Beto Díaz', 'Prueba Piloto'])
    fireEvent.click(within(encabezado('Mes')).getByRole('button'))
    expect(encabezado('Mes')).toHaveAttribute('aria-sort', 'ascending')
    expect(nombresControl()).toEqual(['Prueba Piloto', 'Beto Díaz', 'Ana Rojas'])
    fireEvent.click(within(encabezado('Tripulante')).getByRole('button'))
    expect(nombresControl()).toEqual(['Ana Rojas', 'Beto Díaz', 'Prueba Piloto'])
    expect(encabezado('Tripulante')).toHaveAttribute('aria-sort', 'ascending')
    expect(encabezado('Mes')).toHaveAttribute('aria-sort', 'none')
  })

  it('cambiar la fecha recalcula la tabla', async () => {
    renderizar(`/direccion/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas por tripulante' })
    fireEvent.change(screen.getByLabelText('Fecha de referencia'), {
      target: { value: '2026-05-02' },
    })
    await waitFor(() => {
      const ana = filasControl().find((f) => f.textContent?.includes('Ana Rojas')) as HTMLElement
      expect(within(ana).getAllByRole('cell')[0]).toHaveTextContent('50:00')
    })
  })

  it('al hacer clic en un tripulante abre su panel con las mismas cifras y la misma fecha', async () => {
    const router = renderizar(`/direccion/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas por tripulante' })
    const fila = filasControl().find((f) => f.textContent?.includes('Prueba Piloto')) as HTMLElement
    const enControl = within(fila)
      .getAllByRole('cell')
      .slice(0, 5)
      .map((c) => c.textContent?.split(' ')[0] ?? '')
    fireEvent.click(within(fila).getByRole('link', { name: 'Prueba Piloto' }))

    expect(
      await screen.findByRole('region', { name: 'Horas de Prueba Piloto' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/horas')
    expect((screen.getByLabelText('Fecha de referencia') as HTMLInputElement).value).toBe(REF)
    const enPanel = metros().map((m) => (m.textContent ?? '').match(/\d+:\d{2}/)?.[0])
    // "02:00" y "00:00 / 00:00%" salen del texto de la celda: se compara solo la hora.
    expect(enPanel).toEqual(enControl.map((t) => t.match(/\d+:\d{2}/)?.[0]))
  })

  it('sin pilotos activos lo dice', async () => {
    controlSimulado.sembrar('tripulantes_directorio', [
      { id: 't-oscar', nombre: 'Oscar Operador', cargo: 'operador', activo: true },
    ])
    controlSimulado.conSesion('director')
    const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createMemoryRouter([{ path: '/', element: <ControlHorasPage /> }])
    render(
      <QueryClientProvider client={cliente}>
        <ProveedorSesion>
          <RouterProvider router={router} />
        </ProveedorSesion>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('No hay pilotos ni copilotos activos')).toBeInTheDocument()
  })
})

describe('Control de horas: horas por aeronave', () => {
  it('muestra la flota y la tabla piloto × aeronave del periodo elegido', async () => {
    renderizar(`/direccion/horas?fecha=${REF}`)
    const flota = await screen.findByRole('table', { name: 'Tiempo de la flota por aeronave' })
    expect(within(flota).getByRole('row', { name: /HK900/ })).toBeInTheDocument()
    expect(within(flota).getByRole('row', { name: /Total de la flota/ })).toBeInTheDocument()
    const cruzada = screen.getByRole('table', { name: 'Tiempo por piloto y aeronave' })
    expect(within(cruzada).getByRole('columnheader', { name: 'HK900' })).toBeInTheDocument()
    expect(within(cruzada).queryByText('Víctor Retirado')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: 'anio' } })
    expect(screen.getByText(/Del 01\/01\/2026 al 31\/12\/2026/)).toBeInTheDocument()
  })
})

describe('Horas: porcentaje hacia abajo y estado exacto', () => {
  it('80,99 % se ve como 80 % y 99,98 % como 99 % pero sigue ámbar, no rojo', async () => {
    // Mes de 5399 min (89:59 de 90:00): 99,98 %. Un solo vuelo largo basta para la prueba.
    sembrar([fila('v-x', '2026-05-02', 't-ana', 5399)])
    controlSimulado.conSesion('director')
    const router = createMemoryRouter([{ path: '/horas', element: <HorasPage /> }], {
      initialEntries: [`/horas?fecha=${REF}`],
    })
    const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={cliente}>
        <ProveedorSesion>
          <RouterProvider router={router} />
        </ProveedorSesion>
      </QueryClientProvider>,
    )
    await screen.findByRole('region', { name: 'Horas de Ana Rojas' })
    const mes = metros()[2]
    expect(mes).toHaveTextContent('89:59 · Límite: 90 h')
    expect(mes).toHaveTextContent('Atención: 99 % del límite')
    expect(within(mes).getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      expect.stringContaining('(99 %)'),
    )
    expect(within(mes).queryByText(/Límite (alcanzado|excedido)/)).not.toBeInTheDocument()
  })
})

describe('Horas: vuelos externos (Fase 9.3b)', () => {
  // Prueba Piloto: 2 h de la compañía el 20 de mayo y un vuelo externo de 8 h ese mismo día.
  function sembrarExterno() {
    controlSimulado.sembrar('vuelos_externos', [
      {
        id: 'ext-1',
        tripulante_id: 't-piloto',
        fecha: '2026-05-20',
        tiempo_total_min: 480,
        matricula: 'N777',
      },
    ])
  }

  it('cuentan en las horas y la fatiga del piloto y salen marcados en el tiempo por aeronave', async () => {
    sembrarExterno()
    renderizar(`/horas?fecha=${REF}`, 'piloto')
    await screen.findByRole('region', { name: /^Horas de / })
    // Día: 02:00 de la compañía + 08:00 externo = 10:00 (pasa de 9 h).
    expect(metros()[0]).toHaveTextContent('10:00 · Límite: 9 h')
    expect(screen.getByText('20/05/2026: 10:00 h (límite 9 h)')).toBeInTheDocument()
    const tabla = screen.getByRole('region', { name: 'Tiempo volado por aeronave' })
    const externo = within(tabla).getByRole('row', { name: /N777 \(externo\)/ })
    expect(externo).toHaveTextContent('08:00')
    expect(externo).toHaveTextContent('—')
  })

  it('cuentan en el control de horas, pero no en las horas de la flota', async () => {
    sembrarExterno()
    renderizar(`/direccion/horas?fecha=${REF}`)
    await screen.findByRole('region', { name: 'Horas por tripulante' })
    const fila = filasControl().find((x) => x.textContent?.includes('Prueba Piloto'))
    expect(within(fila as HTMLElement).getAllByRole('cell')[0]).toHaveTextContent('10:00')
    const flota = await screen.findByRole('table', { name: 'Tiempo de la flota por aeronave' })
    expect(flota).not.toHaveTextContent('N777')
    const cruzada = screen.getByRole('table', { name: 'Tiempo por piloto y aeronave' })
    expect(cruzada).not.toHaveTextContent('N777')
  })
})

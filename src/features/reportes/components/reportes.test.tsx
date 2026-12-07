import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, errorStorage } from '@/test/supabaseSimulado'
import { AerocivilLayout } from './AerocivilLayout'
import { BasesDeDatosPage } from './BasesDeDatosPage'
import { EstadisticasPage } from './EstadisticasPage'
import { LimpiezaPage } from './LimpiezaPage'
import { RespaldosPage } from './RespaldosPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// El rol de la sesión lo fija cada prueba (AerocivilLayout solo muestra «Importar Excel» al admin).
const sesion = vi.hoisted(() => ({ rol: 'admin' as 'admin' | 'director' }))
vi.mock('@/features/sesion', () => ({
  useSesion: () => ({ perfil: { rol: sesion.rol } }),
}))

// La descarga del navegador no se ejecuta en las pruebas.
const simulado = vi.hoisted(() => ({ descargarArchivo: vi.fn() }))
vi.mock('@/shared/utils/descargas', async (original) => ({
  ...(await original<typeof import('@/shared/utils/descargas')>()),
  descargarArchivo: simulado.descargarArchivo,
}))

const ESPERA = { timeout: 3000 }
const SIN_PERMISO = 'No tienes permiso para hacer esta acción.'

function renderizar(pagina: React.ReactNode) {
  const router = createMemoryRouter(
    [
      { path: '/', element: pagina },
      { path: '/direccion/aerocivil/reportes', element: <p>Pantalla de reportes</p> },
    ],
    { initialEntries: ['/'] },
  )
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <RouterProvider router={router} />
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
  return router
}

const celdas = (fila: HTMLElement) =>
  Array.from(fila.querySelectorAll('th, td')).map((c) => c.textContent)

const filaDe = (tabla: string, texto: string) =>
  within(screen.getByRole('table', { name: tabla }))
    .getAllByRole('row')
    .find((f) => f.textContent?.startsWith(texto)) as HTMLElement

/** Pulsa el botón de confirmar del diálogo abierto. */
function confirmarDialogo(nombreDelDialogo: string, boton: string) {
  fireEvent.click(
    within(screen.getByRole('dialog', { name: nombreDelDialogo })).getByRole('button', {
      name: boton,
    }),
  )
}

beforeEach(() => {
  controlSimulado.reiniciar()
  simulado.descargarArchivo.mockReset()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-06T15:00:00Z') })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('AerocivilLayout', () => {
  function renderizarLayout() {
    const router = createMemoryRouter(
      [
        {
          path: '/direccion/aerocivil',
          element: <AerocivilLayout />,
          children: [{ path: 'estadisticas', element: <p>Contenido</p> }],
        },
      ],
      { initialEntries: ['/direccion/aerocivil/estadisticas'] },
    )
    render(<RouterProvider router={router} />)
  }

  it('el admin ve Reportes, Estadísticas, Bases de datos e Importar Excel y se marca la actual', async () => {
    sesion.rol = 'admin'
    renderizarLayout()
    const nav = await screen.findByRole('navigation', { name: 'Secciones de Aerocivil' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => [l.textContent, l.getAttribute('href')]),
    ).toEqual([
      ['Reportes', '/direccion/aerocivil/reportes'],
      ['Estadísticas', '/direccion/aerocivil/estadisticas'],
      ['Bases de datos', '/direccion/aerocivil/bases-de-datos'],
      ['Importar Excel', '/direccion/aerocivil/importar'],
    ])
    expect(within(nav).getByRole('link', { name: 'Estadísticas' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByText('Contenido')).toBeInTheDocument()
  })

  it('el director no ve Importar Excel', async () => {
    sesion.rol = 'director'
    renderizarLayout()
    const nav = await screen.findByRole('navigation', { name: 'Secciones de Aerocivil' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['Reportes', 'Estadísticas', 'Bases de datos'])
  })
})

describe('EstadisticasPage', () => {
  function sembrar() {
    controlSimulado.sembrar('aeronaves', [{ id: 'a1', matricula: 'HK900', modelo: 'C208' }])
    controlSimulado.sembrar('tripulantes_directorio', [
      { id: 'p1', nombre: 'PRUEBA Piloto', cargo: 'piloto' },
      { id: 'p2', nombre: 'PRUEBA Copiloto', cargo: 'copiloto' },
    ])
    const base = {
      aeronave_id: 'a1',
      piloto_id: 'p1',
      tiempo_visual_min: null,
      tiempo_instrumentos_min: null,
      combustible_tipo: null,
      combustible_tanqueado: null,
      combustible_tanqueado_unidad: null,
    }
    controlSimulado.sembrar('vuelos', [
      {
        ...base,
        fecha: '2026-12-02',
        copiloto_id: 'p2',
        tiempo_total_min: 90,
        tiempo_vuelo_min: 80,
        tipo_vuelo: 'ferry',
        combustible_tipo: 'jet_a1',
        combustible_tanqueado: 100,
        combustible_tanqueado_unidad: 'gal',
      },
      {
        ...base,
        fecha: '2026-12-20',
        copiloto_id: null,
        tiempo_total_min: 60,
        tiempo_vuelo_min: 50,
        tipo_vuelo: null,
      },
      {
        ...base,
        fecha: '2026-11-10',
        copiloto_id: null,
        tiempo_total_min: 30,
        tiempo_vuelo_min: 25,
        tipo_vuelo: null,
      },
    ])
  }

  const valor = (titulo: string) =>
    screen.getByText(titulo, { selector: 'dt' }).parentElement?.querySelector('dd')?.textContent

  it('muestra indicadores, tablas por aeronave y tipo, detalle y comparación del mes actual', async () => {
    sembrar()
    renderizar(<EstadisticasPage />)
    expect(await screen.findByText('Indicadores · Diciembre de 2026', {}, ESPERA)).toBeVisible()
    expect(valor('Vuelos')).toBe('2')
    expect(valor('Tiempo total')).toBe('02:30')
    expect(valor('Tiempo de vuelo')).toBe('02:10')
    expect(valor('Visual')).toBe('00:00')
    expect(valor('Instrumentos')).toBe('00:00')
    expect(valor('Combustible tanqueado')).toBe('100,0 gal · 670,0 lb')

    expect(celdas(filaDe('Estadística por aeronave', 'HK900'))).toEqual([
      'HK900',
      '2',
      '02:30',
      '02:10',
    ])
    expect(celdas(filaDe('Estadística por tipo de vuelo', 'Ferry'))).toEqual([
      'Ferry',
      '1',
      '01:30',
      '01:20',
    ])
    expect(celdas(filaDe('Estadística por tipo de vuelo', 'Sin tipo'))).toEqual([
      'Sin tipo',
      '1',
      '01:00',
      '00:50',
    ])

    // «Detalle · mes»: solo estas columnas, sin descanso ni día libre.
    const detalle = screen.getByRole('table', { name: 'Detalle del mes por tripulante' })
    expect(
      within(detalle)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual(['Piloto', 'Quincena 1', 'Quincena 2', 'Mes', 'Vuelos', 'Días de vuelo'])
    expect(celdas(filaDe('Detalle del mes por tripulante', 'PRUEBA Piloto'))).toEqual([
      'PRUEBA Piloto',
      '01:30',
      '01:00',
      '02:30',
      '2',
      '2',
    ])
    expect(celdas(filaDe('Detalle del mes por tripulante', 'PRUEBA Copiloto'))).toEqual([
      'PRUEBA Copiloto',
      '01:30',
      '00:00',
      '01:30',
      '1',
      '1',
    ])

    // Comparación: 12 meses con su barra, de enero a diciembre de 2026.
    const nombre = 'Comparación de los últimos 12 meses'
    const comparacion = screen.getByRole('table', { name: nombre })
    expect(within(comparacion).getAllByRole('row')).toHaveLength(13)
    expect(celdas(filaDe(nombre, 'Dic 2026')).slice(0, 4)).toEqual([
      'Dic 2026',
      '2',
      '02:30',
      '02:10',
    ])
    expect(celdas(filaDe(nombre, 'Nov 2026')).slice(0, 4)).toEqual([
      'Nov 2026',
      '1',
      '00:30',
      '00:25',
    ])
    expect(
      within(comparacion).getByRole('progressbar', { name: 'Tiempo total de Dic 2026' }),
    ).toHaveAttribute('aria-valuetext', '02:30')
    expect(
      within(comparacion).getByRole('progressbar', { name: 'Tiempo total de Ene 2026' }),
    ).toHaveAttribute('aria-valuenow', '0')
  })

  it('cambiar el mes recalcula todo', async () => {
    sembrar()
    renderizar(<EstadisticasPage />)
    await screen.findByText('Indicadores · Diciembre de 2026', {}, ESPERA)
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '2026-11' } })
    expect(await screen.findByText('Indicadores · Noviembre de 2026', {}, ESPERA)).toBeVisible()
    expect(valor('Vuelos')).toBe('1')
  })

  it('un mes sin vuelos muestra mensajes vacíos y ceros', async () => {
    renderizar(<EstadisticasPage />)
    expect(await screen.findByText('Indicadores · Diciembre de 2026', {}, ESPERA)).toBeVisible()
    expect(screen.getAllByText('Sin vuelos en este mes.')).toHaveLength(2)
    expect(screen.getByText('Ningún tripulante tiene horas en este mes.')).toBeVisible()
    expect(valor('Combustible tanqueado')).toBe('0,0 gal · 0,0 lb')
  })

  it('avisa los vuelos con tanqueado en galones sin tipo de combustible', async () => {
    controlSimulado.sembrar('aeronaves', [{ id: 'a1', matricula: 'HK900', modelo: null }])
    controlSimulado.sembrar('vuelos', [
      {
        fecha: '2026-12-02',
        aeronave_id: 'a1',
        piloto_id: 'p1',
        tiempo_total_min: 10,
        tiempo_vuelo_min: 10,
        combustible_tanqueado: 50,
        combustible_tanqueado_unidad: 'gal',
      },
    ])
    renderizar(<EstadisticasPage />)
    expect(
      await screen.findByText(/1 vuelo\(s\) tanquearon en galones sin tipo/, {}, ESPERA),
    ).toBeVisible()
  })

  it('sin un mes válido no consulta y lo pide', async () => {
    renderizar(<EstadisticasPage />)
    await screen.findByText('Indicadores · Diciembre de 2026', {}, ESPERA)
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '' } })
    expect(await screen.findByText('Elige un mes.')).toBeVisible()
    expect(screen.queryByText(/Indicadores ·/)).not.toBeInTheDocument()
  })

  it('un error se muestra en español y se puede reintentar', async () => {
    controlSimulado.fallar('vuelos', 'select', errorPostgrest('42501'))
    renderizar(<EstadisticasPage />)
    expect(
      await screen.findByText('No se pudieron cargar las estadísticas', {}, ESPERA),
    ).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Indicadores · Diciembre de 2026', {}, ESPERA)).toBeVisible()
  })

  it('enlaza el archivo de reportes por mes', async () => {
    const router = renderizar(<EstadisticasPage />)
    fireEvent.click(await screen.findByRole('link', { name: 'Reportes → Archivo de reportes' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/direccion/aerocivil/reportes'),
    )
  })
})

describe('BasesDeDatosPage', () => {
  function sembrar() {
    controlSimulado.sembrar('aeronaves', [
      {
        id: 'a1',
        matricula: 'HK900',
        modelo: 'C208',
        intervalo_servicio_min: 3000,
        horas_iniciales_min: 0,
        servicio_base_min: 0,
        activa: true,
      },
    ])
    controlSimulado.sembrar('tripulantes', [
      { id: 'p1', nombre: 'PRUEBA Piloto', cargo: 'piloto', activo: true },
    ])
    controlSimulado.sembrar('vuelos', [
      {
        fecha: '2026-12-04',
        aeronave_id: 'a1',
        piloto_id: 'p1',
        origen: 'SKAR',
        destino: 'SKAR',
        tiempo_total_min: 90,
        tiempo_vuelo_min: 80,
      },
    ])
    controlSimulado.sembrar('aeropuertos', [
      { codigo_oaci: 'SKAR', descripcion: 'El Edén, Armenia', activo: true },
    ])
  }

  it('muestra una pestaña por tabla con su cantidad y cambia de tabla', async () => {
    sembrar()
    renderizar(<BasesDeDatosPage />)
    const pestanas = await screen.findByRole('tablist', { name: 'Tablas' }, ESPERA)
    expect(
      within(pestanas)
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual([
      'Vuelos (1)',
      'Tripulantes (1)',
      'Aeronaves (1)',
      'Programación (0)',
      'Horas importadas (0)',
      'Aeropuertos (1)',
    ])
    expect(screen.getByRole('tab', { name: 'Vuelos (1)' })).toHaveAttribute('aria-selected', 'true')
    expect(celdas(filaDe('Tabla Vuelos', '2026-12-04'))).toContain('PRUEBA Piloto')

    fireEvent.click(screen.getByRole('tab', { name: 'Aeronaves (1)' }))
    expect(celdas(filaDe('Tabla Aeronaves', 'HK900'))).toEqual([
      'HK900',
      'C208',
      '50:00',
      '00:00',
      '00:00',
      'Sí',
    ])

    fireEvent.click(screen.getByRole('tab', { name: 'Programación (0)' }))
    expect(screen.getByText('No hay registros en Programación.')).toBeVisible()
  })

  it('muestra solo las primeras 200 filas y lo dice', async () => {
    controlSimulado.sembrar(
      'aeropuertos',
      Array.from({ length: 201 }, (_, i) => ({
        codigo_oaci: `SK${String(i).padStart(2, '0')}`,
        descripcion: 'Prueba',
        activo: true,
      })),
    )
    renderizar(<BasesDeDatosPage />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Aeropuertos (201)' }, ESPERA))
    expect(screen.getByText(/Se muestran las primeras 200 de 201 filas/)).toBeVisible()
    expect(
      within(screen.getByRole('table', { name: 'Tabla Aeropuertos' })).getAllByRole('row'),
    ).toHaveLength(201)
  })

  it('«Exportar a Excel» descarga un solo libro con todas las tablas', async () => {
    sembrar()
    renderizar(<BasesDeDatosPage />)
    const boton = screen.getByRole('button', { name: 'Exportar a Excel' })
    expect(boton).toBeDisabled()
    await screen.findByRole('tablist', { name: 'Tablas' }, ESPERA)
    expect(boton).toBeEnabled()
    fireEvent.click(boton)
    expect(
      await screen.findByText('Se descargó bases-de-datos-2026-12-06.xlsx.', {}, ESPERA),
    ).toBeVisible()
    expect(simulado.descargarArchivo).toHaveBeenCalledTimes(1)
    const [nombre, datos, tipo] = simulado.descargarArchivo.mock.calls[0]
    expect(nombre).toBe('bases-de-datos-2026-12-06.xlsx')
    expect(String.fromCharCode(datos[0], datos[1])).toBe('PK')
    expect(tipo).toContain('spreadsheetml')
  })

  it('un error de lectura se muestra y se puede reintentar', async () => {
    controlSimulado.fallar('aeronaves', 'select', errorPostgrest('42501'))
    renderizar(<BasesDeDatosPage />)
    expect(await screen.findByText('No se pudieron cargar las tablas', {}, ESPERA)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('tablist', { name: 'Tablas' }, ESPERA)).toBeVisible()
  })

  it('si falla la descarga del libro, lo avisa', async () => {
    sembrar()
    simulado.descargarArchivo.mockImplementation(() => {
      throw new Error('no se pudo descargar')
    })
    renderizar(<BasesDeDatosPage />)
    await screen.findByRole('tablist', { name: 'Tablas' }, ESPERA)
    fireEvent.click(screen.getByRole('button', { name: 'Exportar a Excel' }))
    expect(await screen.findByText('no se pudo descargar', {}, ESPERA)).toBeVisible()
  })
})

describe('RespaldosPage', () => {
  it('descarga el respaldo, lo guarda en el servidor y aparece en la lista', async () => {
    controlSimulado.sembrar('aeronaves', [{ id: 'a1', matricula: 'HK900' }])
    renderizar(<RespaldosPage />)
    expect(await screen.findByText('Todavía no hay respaldos guardados.', {}, ESPERA)).toBeVisible()
    fireEvent.change(screen.getByLabelText('Nota (opcional)'), { target: { value: 'Prueba' } })
    fireEvent.click(screen.getByRole('button', { name: 'Descargar respaldo' }))
    expect(
      await screen.findByText(
        'Se descargó respaldo-2026-12-06-1000.json (1 filas) y quedó guardado en el servidor.',
        {},
        ESPERA,
      ),
    ).toBeVisible()
    // El archivo es el JSON del respaldo, con la tabla de aeronaves y su conteo.
    const [nombre, datos, tipo] = simulado.descargarArchivo.mock.calls[0]
    expect(nombre).toBe('respaldo-2026-12-06-1000.json')
    expect(tipo).toBe('application/json')
    const contenido = JSON.parse(new TextDecoder().decode(datos))
    expect(contenido.conteos.aeronaves).toBe(1)
    const tabla = await screen.findByRole('table', { name: 'Respaldos guardados' }, ESPERA)
    expect(celdas(within(tabla).getAllByRole('row')[1]).slice(0, 2)).toEqual([
      '06/12/2026, 10:00',
      'Prueba',
    ])
    expect(controlSimulado.archivos('respaldos')).toHaveLength(1)
    expect(screen.getByLabelText('Nota (opcional)')).toHaveValue('')
  })

  it('si no se pudo guardar en el servidor, la descarga sale y se avisa', async () => {
    controlSimulado.fallarStorage('respaldos', 'upload', errorStorage(403, 'denegado'))
    renderizar(<RespaldosPage />)
    await screen.findByText('Todavía no hay respaldos guardados.', {}, ESPERA)
    fireEvent.click(screen.getByRole('button', { name: 'Descargar respaldo' }))
    expect(
      await screen.findByText(/pero no quedó guardado en el servidor/, {}, ESPERA),
    ).toBeVisible()
    expect(simulado.descargarArchivo).toHaveBeenCalledTimes(1)
  })

  it('si no puede leer las tablas, no descarga y lo avisa', async () => {
    controlSimulado.fallar('vuelos', 'select', errorPostgrest('42501'))
    renderizar(<RespaldosPage />)
    await screen.findByText('Todavía no hay respaldos guardados.', {}, ESPERA)
    fireEvent.click(screen.getByRole('button', { name: 'Descargar respaldo' }))
    expect(await screen.findByText(SIN_PERMISO, {}, ESPERA)).toBeVisible()
    expect(simulado.descargarArchivo).not.toHaveBeenCalled()
  })

  describe('con respaldos guardados', () => {
    const DESCARGAR_R1 = 'Descargar el respaldo del 05/12/2026, 10:00'
    const BORRAR_R1 = 'Borrar el respaldo del 05/12/2026, 10:00'
    const BORRAR_R2 = 'Borrar el respaldo del 01/12/2026, 10:00'

    beforeEach(() => {
      controlSimulado.sembrar('respaldos', [
        {
          id: 'r1',
          fecha: '2026-12-05T15:00:00Z',
          nota: 'Antes de la fase 9',
          ruta: 'r1.json',
          tamano_bytes: 1536,
        },
        {
          id: 'r2',
          fecha: '2026-12-01T15:00:00Z',
          nota: null,
          ruta: 'r2.json',
          tamano_bytes: null,
        },
      ])
      controlSimulado.sembrarArchivos('respaldos', ['r1.json', 'r2.json'])
    })

    it('lista fecha, nota y tamaño del más reciente al más antiguo', async () => {
      renderizar(<RespaldosPage />)
      const tabla = await screen.findByRole('table', { name: 'Respaldos guardados' }, ESPERA)
      const filas = within(tabla).getAllByRole('row').slice(1)
      expect(celdas(filas[0]).slice(0, 3)).toEqual([
        '05/12/2026, 10:00',
        'Antes de la fase 9',
        '1,5 KB',
      ])
      expect(celdas(filas[1]).slice(0, 3)).toEqual(['01/12/2026, 10:00', '', ''])
    })

    it('descarga un respaldo con su nombre', async () => {
      const ir = vi.fn()
      vi.stubGlobal('location', { ...window.location, assign: ir })
      renderizar(<RespaldosPage />)
      fireEvent.click(await screen.findByRole('button', { name: DESCARGAR_R1 }, ESPERA))
      await waitFor(
        () =>
          expect(ir).toHaveBeenCalledWith(
            expect.stringContaining('&download=respaldo-2026-12-05-1000.json'),
          ),
        ESPERA,
      )
    })

    it('si el archivo ya no existe, lo avisa', async () => {
      controlSimulado.sembrar('respaldos', [
        {
          id: 'r3',
          fecha: '2026-12-06T15:00:00Z',
          nota: null,
          ruta: 'falta.json',
          tamano_bytes: 1,
        },
      ])
      renderizar(<RespaldosPage />)
      fireEvent.click(
        await screen.findByRole(
          'button',
          { name: 'Descargar el respaldo del 06/12/2026, 10:00' },
          ESPERA,
        ),
      )
      expect(await screen.findByText('El archivo ya no existe.', {}, ESPERA)).toBeVisible()
    })

    it('borrar pide confirmación; cancelar no borra y confirmar sí', async () => {
      renderizar(<RespaldosPage />)
      fireEvent.click(await screen.findByRole('button', { name: BORRAR_R1 }, ESPERA))
      const dialogo = screen.getByRole('dialog', { name: 'Borrar respaldo' })
      expect(within(dialogo).getByText(/«Antes de la fase 9»/)).toBeVisible()
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(controlSimulado.filas('respaldos')).toHaveLength(2)

      fireEvent.click(screen.getByRole('button', { name: BORRAR_R1 }))
      confirmarDialogo('Borrar respaldo', 'Borrar respaldo')
      expect(await screen.findByText('Respaldo borrado.', {}, ESPERA)).toBeVisible()
      expect(controlSimulado.filas('respaldos').map((r) => r.id)).toEqual(['r2'])
      expect(controlSimulado.archivos('respaldos')).toEqual(['r2.json'])
    })

    it('si el archivo no se pudo borrar, manda a Limpieza', async () => {
      controlSimulado.fallarStorage('respaldos', 'remove', errorStorage(500))
      renderizar(<RespaldosPage />)
      fireEvent.click(await screen.findByRole('button', { name: BORRAR_R2 }, ESPERA))
      confirmarDialogo('Borrar respaldo', 'Borrar respaldo')
      expect(await screen.findByText(/quítalo en Limpieza/, {}, ESPERA)).toBeVisible()
    })

    it('un error al borrar se muestra', async () => {
      controlSimulado.fallar('respaldos', 'delete', errorPostgrest('42501'))
      renderizar(<RespaldosPage />)
      fireEvent.click(await screen.findByRole('button', { name: BORRAR_R2 }, ESPERA))
      confirmarDialogo('Borrar respaldo', 'Borrar respaldo')
      expect(await screen.findByText(SIN_PERMISO, {}, ESPERA)).toBeVisible()
    })
  })

  it('explica que la restauración todavía no está disponible', async () => {
    renderizar(<RespaldosPage />)
    expect(
      await screen.findByText(/La restauración todavía no está disponible/, {}, ESPERA),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: /Restaurar/ })).not.toBeInTheDocument()
  })

  it('un error al listar se muestra y se puede reintentar', async () => {
    controlSimulado.fallar('respaldos', 'select', errorPostgrest('42501'))
    renderizar(<RespaldosPage />)
    expect(await screen.findByText('No se pudieron cargar los respaldos', {}, ESPERA)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Todavía no hay respaldos guardados.', {}, ESPERA)).toBeVisible()
  })
})

describe('LimpiezaPage', () => {
  const VIEJO = { tamano: 2048, creado: '2026-12-01T15:00:00.000Z' }
  const MARCAR_SUELTO = 'Marcar v1/suelto.pdf'

  function sembrar() {
    controlSimulado.sembrar('adjuntos', [{ bucket: 'vuelos-adjuntos', ruta: 'v1/a.pdf' }])
    controlSimulado.sembrarArchivos('vuelos-adjuntos', ['v1/a.pdf', 'v1/suelto.pdf'], VIEJO)
    controlSimulado.sembrarArchivos('reportes', ['mensuales/2026-11/viejo.pdf'], {
      tamano: 3 * 1024 * 1024,
      creado: '2026-11-30T15:00:00.000Z',
    })
  }

  const filaHuerfana = (ruta: string) =>
    within(screen.getByRole('table', { name: 'Archivos huérfanos' }))
      .getAllByRole('row')
      .find((f) => f.textContent?.includes(ruta)) as HTMLElement

  it('lista solo los archivos sin fila, con carpeta, tamaño y fecha', async () => {
    sembrar()
    renderizar(<LimpiezaPage />)
    expect(
      await screen.findByText(/2 archivo\(s\) sin fila · 3,0 MB en total/, {}, ESPERA),
    ).toBeVisible()
    expect(celdas(filaHuerfana('v1/suelto.pdf')).slice(1)).toEqual([
      'vuelos-adjuntos',
      'v1/suelto.pdf',
      '2,0 KB',
      '01/12/2026, 10:00',
    ])
    expect(celdas(filaHuerfana('viejo.pdf')).slice(1)).toEqual([
      'reportes',
      'mensuales/2026-11/viejo.pdf',
      '3,0 MB',
      '30/11/2026, 10:00',
    ])
    expect(screen.queryByText('v1/a.pdf')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Borrar los marcados \(0\)/ })).toBeDisabled()
  })

  it('borra solo los marcados, después de confirmar', async () => {
    sembrar()
    renderizar(<LimpiezaPage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: MARCAR_SUELTO }, ESPERA))
    fireEvent.click(screen.getByRole('button', { name: 'Borrar los marcados (1)' }))
    const dialogo = screen.getByRole('dialog', { name: 'Borrar archivos huérfanos' })
    expect(within(dialogo).getByText(/Se borrarán 1 archivo\(s\) \(2,0 KB\)/)).toBeVisible()
    // Cancelar no borra.
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(controlSimulado.archivos('vuelos-adjuntos')).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'Borrar los marcados (1)' }))
    confirmarDialogo('Borrar archivos huérfanos', 'Borrar archivos')
    expect(await screen.findByText('Se borraron 1 archivo(s).', {}, ESPERA)).toBeVisible()
    expect(controlSimulado.archivos('vuelos-adjuntos')).toEqual(['v1/a.pdf'])
    expect(controlSimulado.archivos('reportes')).toEqual(['mensuales/2026-11/viejo.pdf'])
    expect(await screen.findByText(/1 archivo\(s\) sin fila/, {}, ESPERA)).toBeVisible()
  })

  it('«Marcar todos» marca y desmarca la lista completa', async () => {
    sembrar()
    renderizar(<LimpiezaPage />)
    const todos = await screen.findByRole('checkbox', { name: 'Marcar todos' }, ESPERA)
    fireEvent.click(todos)
    expect(screen.getByRole('button', { name: 'Borrar los marcados (2)' })).toBeEnabled()
    fireEvent.click(todos)
    expect(screen.getByRole('button', { name: 'Borrar los marcados (0)' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: MARCAR_SUELTO }))
    fireEvent.click(screen.getByRole('checkbox', { name: MARCAR_SUELTO }))
    expect(screen.getByRole('button', { name: 'Borrar los marcados (0)' })).toBeDisabled()
  })

  it('un archivo que ya tiene fila al confirmar no se borra y se avisa', async () => {
    sembrar()
    renderizar(<LimpiezaPage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: MARCAR_SUELTO }, ESPERA))
    // Mientras la pantalla está abierta, alguien le crea su fila.
    controlSimulado.sembrar('adjuntos', [{ bucket: 'vuelos-adjuntos', ruta: 'v1/suelto.pdf' }])
    fireEvent.click(screen.getByRole('button', { name: 'Borrar los marcados (1)' }))
    confirmarDialogo('Borrar archivos huérfanos', 'Borrar archivos')
    expect(
      await screen.findByText(/Se borraron 0 archivo\(s\); 1 no se borraron/, {}, ESPERA),
    ).toBeVisible()
    expect(controlSimulado.archivos('vuelos-adjuntos')).toContain('v1/suelto.pdf')
  })

  it('un error al borrar se muestra y no borra nada', async () => {
    sembrar()
    renderizar(<LimpiezaPage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: MARCAR_SUELTO }, ESPERA))
    controlSimulado.fallar('adjuntos', 'select', errorPostgrest('42501'))
    fireEvent.click(screen.getByRole('button', { name: 'Borrar los marcados (1)' }))
    confirmarDialogo('Borrar archivos huérfanos', 'Borrar archivos')
    expect(await screen.findByText(SIN_PERMISO, {}, ESPERA)).toBeVisible()
    expect(controlSimulado.archivos('vuelos-adjuntos')).toContain('v1/suelto.pdf')
  })

  it('sin huérfanos lo dice', async () => {
    controlSimulado.sembrar('adjuntos', [{ bucket: 'vuelos-adjuntos', ruta: 'v1/a.pdf' }])
    controlSimulado.sembrarArchivos('vuelos-adjuntos', ['v1/a.pdf'], VIEJO)
    renderizar(<LimpiezaPage />)
    expect(await screen.findByText('No hay archivos huérfanos.', {}, ESPERA)).toBeVisible()
  })

  it('«Volver a buscar» actualiza la lista', async () => {
    renderizar(<LimpiezaPage />)
    await screen.findByText('No hay archivos huérfanos.', {}, ESPERA)
    controlSimulado.sembrarArchivos('respaldos', ['suelto.json'], VIEJO)
    fireEvent.click(screen.getByRole('button', { name: 'Volver a buscar' }))
    expect(await screen.findByText(/1 archivo\(s\) sin fila/, {}, ESPERA)).toBeVisible()
  })

  it('si no se puede listar un bucket, lo dice y se puede reintentar', async () => {
    controlSimulado.fallarStorage('vuelos-adjuntos', 'list', errorStorage(500))
    renderizar(<LimpiezaPage />)
    expect(await screen.findByText('No se pudieron buscar los archivos', {}, ESPERA)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('No hay archivos huérfanos.', {}, ESPERA)).toBeVisible()
  })
})

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { fechaEnBogota } from '@/domain/tiempos'
import { sumarMeses } from '@/domain/vencimientos'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import {
  controlSimulado,
  errorPostgrest,
  type FilaSimulada,
  type RolPrueba,
} from '@/test/supabaseSimulado'
import { BUCKET_VUELOS } from '../types'
import { DetalleVueloPage } from './DetalleVueloPage'
import { EditarVueloPage } from './EditarVueloPage'
import { HistorialPage } from './HistorialPage'
import { MisVuelosPage } from './MisVuelosPage'
import { escribirTiempo, valorDelTiempo } from '@/test/tiempo'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const hoy = fechaEnBogota(new Date())
const mesActual = hoy.slice(0, 7)
const fechaMesAnterior = sumarMeses(`${mesActual}-15`, -1)

function vuelo(id: string, cambios: FilaSimulada = {}): FilaSimulada {
  return {
    id,
    fecha: `${mesActual}-02`,
    aeronave_id: 'av-900',
    piloto_id: 't-ana',
    copiloto_id: 't-beto',
    operador: null,
    origen: 'SKAR',
    destino: 'SKBO',
    hora_encendido: '08:00',
    hora_apagado: '09:30',
    hora_despegue: '08:05',
    hora_aterrizaje: '09:25',
    tiempo_total_min: 90,
    tiempo_vuelo_min: 80,
    tiempo_visual_min: null,
    tiempo_instrumentos_min: null,
    tipo_vuelo: 'ferry',
    tipo_vuelo_otro: null,
    numero_hoja: null,
    combustible_tipo: null,
    combustible_tanqueado: null,
    combustible_tanqueado_unidad: null,
    combustible_total: null,
    combustible_total_unidad: null,
    combustible_remanente: null,
    combustible_remanente_unidad: null,
    observaciones: null,
    fuente_importacion: null,
    ...cambios,
  }
}

function vuelosBase(): FilaSimulada[] {
  return [
    vuelo('v-1'),
    vuelo('v-2', {
      fecha: `${mesActual}-10`,
      aeronave_id: 'av-901',
      piloto_id: 't-piloto',
      copiloto_id: null,
      tiempo_total_min: 60,
      tiempo_vuelo_min: 50,
      tipo_vuelo: 'survey',
    }),
    vuelo('v-3', { fecha: fechaMesAnterior, tipo_vuelo: 'otro', tipo_vuelo_otro: 'Fotografía' }),
  ]
}

function sembrar(vuelos: FilaSimulada[]) {
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-piloto', nombre: 'Prueba Piloto', cargo: 'piloto', activo: true },
    { id: 't-ana', nombre: 'Ana Rojas', cargo: 'piloto', activo: true },
    { id: 't-beto', nombre: 'Beto Díaz', cargo: 'copiloto', activo: true },
    { id: 't-oscar', nombre: 'Oscar Operador', cargo: 'operador', activo: true },
  ])
  const aeronave = (id: string, matricula: string, activa: boolean) => ({
    id,
    matricula,
    modelo: null,
    intervalo_servicio_min: 6000,
    horas_iniciales_min: 0,
    servicio_base_min: 0,
    activa,
  })
  controlSimulado.sembrar('aeronaves', [
    aeronave('av-900', 'HK900', true),
    aeronave('av-901', 'HK901', true),
    aeronave('av-old', 'HK111', false),
  ])
  controlSimulado.sembrar('aeropuertos', [
    { id: 'ap-skar', codigo_oaci: 'SKAR', descripcion: 'El Edén, Armenia', activo: true },
    { id: 'ap-skbo', codigo_oaci: 'SKBO', descripcion: 'El Dorado, Bogotá', activo: true },
  ])
  controlSimulado.sembrar('vuelos', vuelos)
}

interface Opciones {
  vuelos?: FilaSimulada[]
  antes?: () => void
}

function renderizar(ruta: string, rol: RolPrueba = 'director', opciones: Opciones = {}) {
  sembrar(opciones.vuelos ?? vuelosBase())
  opciones.antes?.()
  controlSimulado.conSesion(rol)
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <Outlet />,
        children: [
          { path: 'historial', element: <HistorialPage /> },
          {
            path: 'historial/:id',
            element: <DetalleVueloPage rutaLista="/historial" puedeGestionar />,
          },
          { path: 'historial/:id/editar', element: <EditarVueloPage /> },
          { path: 'mis-vuelos', element: <MisVuelosPage /> },
          {
            path: 'mis-vuelos/:id',
            element: <DetalleVueloPage rutaLista="/mis-vuelos" puedeGestionar={false} />,
          },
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

const filas = () =>
  within(screen.getByRole('region', { name: 'Historial de vuelos' }))
    .getAllByRole('row')
    .slice(1)
const totales = () => screen.getByTestId('totales-vuelos')

beforeEach(() => controlSimulado.reiniciar())

describe('Historial', () => {
  it('muestra el mes actual por fecha descendente, con totales del filtro', async () => {
    renderizar('/historial')
    await screen.findByTestId('totales-vuelos')
    const f = filas()
    expect(f).toHaveLength(2)
    expect(f[0]).toHaveTextContent('HK901')
    expect(f[0]).toHaveTextContent('Prueba Piloto')
    expect(f[1]).toHaveTextContent('HK900')
    expect(f[1]).toHaveTextContent('Ana Rojas')
    expect(f[1]).toHaveTextContent('Beto Díaz')
    expect(f[1]).toHaveTextContent('SKAR → SKBO')
    expect(totales()).toHaveTextContent('2 vuelos')
    expect(totales()).toHaveTextContent('Tiempo total: 02:30')
    expect(totales()).toHaveTextContent('Tiempo de vuelo: 02:10')
  })

  it('sin mes muestra todos los meses', async () => {
    renderizar('/historial')
    await screen.findByTestId('totales-vuelos')
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '' } })
    await waitFor(() => expect(filas()).toHaveLength(3))
    expect(filas()[2]).toHaveTextContent('Otro: Fotografía')
    expect(totales()).toHaveTextContent('3 vuelos')
    expect(totales()).toHaveTextContent('Tiempo total: 04:00')
  })

  it('filtra por aeronave, tripulante (piloto o copiloto) y tipo, y actualiza totales', async () => {
    renderizar('/historial')
    await screen.findByTestId('totales-vuelos')
    fireEvent.change(screen.getByLabelText('Aeronave'), { target: { value: 'av-901' } })
    expect(filas()).toHaveLength(1)
    expect(totales()).toHaveTextContent('1 vuelo ·')
    fireEvent.change(screen.getByLabelText('Aeronave'), { target: { value: '' } })

    fireEvent.change(screen.getByLabelText('Tripulante'), { target: { value: 't-beto' } })
    expect(filas()).toHaveLength(1)
    expect(filas()[0]).toHaveTextContent('HK900')
    fireEvent.change(screen.getByLabelText('Tripulante'), { target: { value: '' } })

    fireEvent.change(screen.getByLabelText('Tipo de vuelo'), { target: { value: 'survey' } })
    expect(filas()).toHaveLength(1)
    expect(filas()[0]).toHaveTextContent('HK901')
    fireEvent.change(screen.getByLabelText('Tipo de vuelo'), { target: { value: 'otro' } })
    expect(await screen.findByText('No hay vuelos con estos filtros.')).toBeInTheDocument()
    expect(totales()).toHaveTextContent('0 vuelos')
  })

  it('un error al cargar muestra el mensaje con Reintentar', async () => {
    sembrar(vuelosBase())
    controlSimulado.conSesion('director')
    controlSimulado.fallar('vuelos', 'select', errorPostgrest('42501'))
    const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={cliente}>
        <ProveedorAvisos>
          <ProveedorSesion>
            <RouterProvider
              router={createMemoryRouter([{ path: '/', element: <HistorialPage /> }])}
            />
          </ProveedorSesion>
        </ProveedorAvisos>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })
})

describe('Detalle del vuelo', () => {
  function sembrarDetalle() {
    controlSimulado.sembrar('adjuntos', [
      {
        id: 'a-1',
        bucket: BUCKET_VUELOS,
        vuelo_id: 'v-1',
        ruta: 'v-1/uuid-hoja.pdf',
        nombre_archivo: 'hoja.pdf',
        tipo_mime: 'application/pdf',
        tamano_bytes: 100,
      },
    ])
    controlSimulado.sembrarArchivos(BUCKET_VUELOS, ['v-1/uuid-hoja.pdf'])
  }

  it('desde la lista: todos los datos, combustible, documentos y observaciones', async () => {
    renderizar('/historial', 'director', {
      antes: sembrarDetalle,
      vuelos: [
        vuelo('v-1', {
          operador: 'Oscar Operador',
          numero_hoja: '123',
          tiempo_visual_min: 60,
          tiempo_instrumentos_min: 30,
          combustible_tipo: 'avgas',
          combustible_total: 100,
          combustible_total_unidad: 'lb',
          combustible_remanente: 40,
          combustible_remanente_unidad: 'lb',
          observaciones: 'Sin novedad',
        }),
      ],
    })
    await screen.findByTestId('totales-vuelos')
    fireEvent.click(await screen.findByRole('link', { name: /Ver vuelo del .* de HK900/ }))
    expect(await screen.findByRole('heading', { name: /Vuelo del .* · HK900/ })).toBeInTheDocument()
    expect(screen.getByText('Oscar Operador')).toBeInTheDocument()
    expect(screen.getByText('123')).toBeInTheDocument()
    expect(screen.getByText('Visual 01:00 · Instrumentos 00:30')).toBeInTheDocument()
    expect(screen.getByText('AVGAS · consumido 60 lb · 10 gal')).toBeInTheDocument()
    expect(screen.getByText('Sin novedad')).toBeInTheDocument()
    const docs = await screen.findByRole('list', { name: 'Documentos del vuelo' })
    expect(docs).toHaveTextContent('hoja.pdf')
  })

  it('Ver abre una URL firmada del documento', async () => {
    renderizar('/historial/v-1', 'director', { antes: sembrarDetalle })
    const ventana = { opener: {}, location: { href: '' }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window)
    fireEvent.click(await screen.findByRole('button', { name: 'Ver hoja.pdf' }))
    await waitFor(() => expect(ventana.location.href).toContain('expira=60'))
    expect(ventana.location.href).toContain(`${BUCKET_VUELOS}/v-1/uuid-hoja.pdf`)
  })

  it('un vuelo que no existe lo dice', async () => {
    renderizar('/historial/no-existe')
    expect(await screen.findByText('No se encontró el vuelo.')).toBeInTheDocument()
  })

  it('director y admin ven Editar y Eliminar', async () => {
    renderizar('/historial/v-1', 'admin')
    expect(await screen.findByRole('link', { name: 'Editar' })).toHaveAttribute(
      'href',
      '/historial/v-1/editar',
    )
    expect(screen.getByRole('button', { name: 'Eliminar' })).toBeInTheDocument()
  })
})

describe('Mis vuelos (piloto)', () => {
  it('lista en solo lectura, sin filtro de tripulante, y el detalle no tiene acciones', async () => {
    renderizar('/mis-vuelos', 'piloto')
    expect(await screen.findByRole('heading', { name: 'Mis vuelos', level: 1 })).toBeInTheDocument()
    await screen.findByTestId('totales-vuelos')
    expect(screen.queryByLabelText('Tripulante')).not.toBeInTheDocument()
    fireEvent.click((await screen.findAllByRole('link', { name: /Ver vuelo del/ }))[0])
    expect(await screen.findByRole('heading', { name: /Vuelo del/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Volver a la lista' })).toHaveAttribute(
      'href',
      '/mis-vuelos',
    )
  })
})

describe('Eliminar vuelo', () => {
  function sembrarAdjunto() {
    controlSimulado.sembrar('adjuntos', [
      {
        id: 'a-1',
        bucket: BUCKET_VUELOS,
        vuelo_id: 'v-1',
        ruta: 'v-1/uuid-hoja.pdf',
        nombre_archivo: 'hoja.pdf',
        tipo_mime: 'application/pdf',
        tamano_bytes: 100,
      },
    ])
    controlSimulado.sembrarArchivos(BUCKET_VUELOS, ['v-1/uuid-hoja.pdf'])
  }

  it('pide confirmación, borra el vuelo y sus documentos y vuelve a la lista', async () => {
    const router = renderizar('/historial/v-1', 'director', { antes: sembrarAdjunto })
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Eliminar vuelo' })
    expect(dialogo).toHaveTextContent('La programación programada de ese día queda como estaba.')
    expect(controlSimulado.filas('vuelos')).toHaveLength(3)
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar vuelo' }))
    expect(await screen.findByText('Vuelo eliminado.')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.pathname).toBe('/historial'))
    expect(controlSimulado.filas('vuelos').map((f) => f.id)).toEqual(['v-2', 'v-3'])
    expect(controlSimulado.filas('adjuntos')).toHaveLength(0)
    expect(controlSimulado.archivos(BUCKET_VUELOS)).toEqual([])
    await screen.findByTestId('totales-vuelos')
    await waitFor(() => expect(filas()).toHaveLength(1))
  })

  it('cancelar no borra nada', async () => {
    renderizar('/historial/v-1')
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')).toHaveLength(3)
  })

  it('si la base no deja borrar (sin permiso), lo dice y el vuelo sigue', async () => {
    renderizar('/historial/v-1')
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }))
    controlSimulado.fallar('vuelos', 'delete', errorPostgrest('42501'))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Eliminar vuelo' }),
    )
    expect(await screen.findByText(/permiso/i)).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')).toHaveLength(3)
  })

  it('si Storage no borra el archivo, el vuelo se elimina y se avisa', async () => {
    renderizar('/historial/v-1', 'director', { antes: sembrarAdjunto })
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }))
    controlSimulado.fallarStorage(BUCKET_VUELOS, 'remove', {
      name: 'StorageApiError',
      message: 'falla',
      status: 500,
      statusCode: '500',
    })
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Eliminar vuelo' }),
    )
    expect(
      await screen.findByText(/no se pudieron borrar sus documentos del almacenamiento/),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')).toHaveLength(2)
  })
})

describe('Editar vuelo', () => {
  const guardarCambios = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

  it('carga los datos del vuelo, guarda los cambios y vuelve al detalle', async () => {
    const router = renderizar('/historial/v-1/editar')
    await screen.findByLabelText('Hora aterrizaje, horas')
    expect(valorDelTiempo('Hora aterrizaje')).toBe('09:25')
    expect(valorDelTiempo('Hora encendido')).toBe('08:00')
    expect(screen.getByLabelText('Aeronave')).toHaveValue('av-900')
    expect(screen.getByLabelText('Piloto')).toHaveValue('t-ana')
    expect(screen.getByTestId('calculo-tiempos')).toHaveTextContent('Tiempo total: 01:30')

    escribirTiempo('Hora apagado', '1000')
    escribirTiempo('Hora aterrizaje', '0955')
    fireEvent.change(screen.getByLabelText('Hoja N°'), { target: { value: '77' } })
    guardarCambios()
    expect(await screen.findByText('Vuelo actualizado correctamente.')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.pathname).toBe('/historial/v-1'))
    const guardado = controlSimulado.filas('vuelos').find((f) => f.id === 'v-1')
    expect(guardado).toMatchObject({
      hora_apagado: '10:00',
      hora_aterrizaje: '09:55',
      tiempo_total_min: 120,
      tiempo_vuelo_min: 110,
      numero_hoja: '77',
    })
    expect(controlSimulado.filas('vuelos')).toHaveLength(3)
  })

  it('mantiene las mismas validaciones del registro', async () => {
    renderizar('/historial/v-1/editar')
    await screen.findByLabelText('Hora aterrizaje, horas')
    escribirTiempo('Hora aterrizaje', '1200')
    guardarCambios()
    expect(
      await screen.findByText(/no puede superar el tiempo total \(01:30\)/),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos').find((f) => f.id === 'v-1')).toMatchObject({
      hora_aterrizaje: '09:25',
    })
  })

  it('un vuelo con aeronave inactiva se puede editar sin cambiarla', async () => {
    renderizar('/historial/v-old/editar', 'director', {
      vuelos: [vuelo('v-old', { aeronave_id: 'av-old' })],
    })
    const aeronave = await screen.findByLabelText('Aeronave')
    expect(aeronave).toHaveValue('av-old')
    fireEvent.change(screen.getByLabelText('Hoja N°'), { target: { value: '5' } })
    guardarCambios()
    await screen.findByText('Vuelo actualizado correctamente.')
    expect(controlSimulado.filas('vuelos')[0]).toMatchObject({
      aeronave_id: 'av-old',
      numero_hoja: '5',
    })
  })

  it('H-01: las horas llegan de la base como HH:MM:SS y se guarda sin reescribirlas', async () => {
    renderizar('/historial/v-seg/editar', 'director', {
      vuelos: [
        vuelo('v-seg', {
          hora_encendido: '08:00:00',
          hora_apagado: '09:30:00',
          hora_despegue: '08:05:00',
          hora_aterrizaje: '09:25:00',
        }),
      ],
    })
    await screen.findByLabelText('Hora encendido, horas')
    expect(valorDelTiempo('Hora encendido')).toBe('08:00')
    expect(valorDelTiempo('Hora apagado')).toBe('09:30')
    expect(valorDelTiempo('Hora despegue')).toBe('08:05')
    expect(valorDelTiempo('Hora aterrizaje')).toBe('09:25')
    expect(screen.getByTestId('calculo-tiempos')).toHaveTextContent('Tiempo total: 01:30')
    fireEvent.change(screen.getByLabelText('Hoja N°'), { target: { value: '78' } })
    guardarCambios()
    expect(await screen.findByText('Vuelo actualizado correctamente.')).toBeInTheDocument()
    expect(screen.queryByText(/Escribe la hora como HH:MM/)).not.toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')[0]).toMatchObject({
      numero_hoja: '78',
      hora_encendido: '08:00',
      tiempo_total_min: 90,
      tiempo_vuelo_min: 80,
    })
  })

  it('agrega y quita documentos', async () => {
    renderizar('/historial/v-1/editar', 'director', {
      antes: () => {
        controlSimulado.sembrar('adjuntos', [
          {
            id: 'a-1',
            bucket: BUCKET_VUELOS,
            vuelo_id: 'v-1',
            ruta: 'v-1/uuid-vieja.pdf',
            nombre_archivo: 'vieja.pdf',
            tipo_mime: 'application/pdf',
            tamano_bytes: 100,
          },
        ])
        controlSimulado.sembrarArchivos(BUCKET_VUELOS, ['v-1/uuid-vieja.pdf'])
      },
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar vieja.pdf' }))
    expect(screen.getByRole('button', { name: 'Conservar vieja.pdf' })).toBeInTheDocument()
    const nueva = new File(['x'], 'nueva.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Documentos del vuelo'), { target: { files: [nueva] } })
    guardarCambios()
    await screen.findByText('Vuelo actualizado correctamente.')
    const adjuntos = controlSimulado.filas('adjuntos')
    expect(adjuntos.map((a) => a.nombre_archivo)).toEqual(['nueva.pdf'])
    expect(controlSimulado.archivos(BUCKET_VUELOS)).toEqual([adjuntos[0].ruta])
  })

  it('muestra los avisos de programación antes de guardar los cambios', async () => {
    controlSimulado.definirFuncion('estado_programado_del_dia', () => [
      { tripulante_id: 't-ana', estado: 'libre' },
    ])
    renderizar('/historial/v-1/editar')
    await screen.findByLabelText('Hora aterrizaje, horas')
    fireEvent.change(screen.getByLabelText('Hoja N°'), { target: { value: '9' } })
    guardarCambios()
    const dialogo = await screen.findByRole('dialog', { name: 'Revisa antes de guardar' })
    expect(dialogo).toHaveTextContent('Ana Rojas estaba programado en LIBRE ese día.')
    expect(controlSimulado.filas('vuelos').find((f) => f.id === 'v-1')?.numero_hoja).toBeNull()
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar de todos modos' }))
    await screen.findByText('Vuelo actualizado correctamente.')
    expect(controlSimulado.filas('vuelos').find((f) => f.id === 'v-1')?.numero_hoja).toBe('9')
  })

  it('el límite no cuenta dos veces el vuelo que se edita', async () => {
    // Ana ya tiene 4 h de otros vuelos ese día + este vuelo guardado (01:30): la base suma 05:30.
    controlSimulado.definirFuncion('horas_para_limites', () => [
      { tripulante_id: 't-ana', fecha: `${mesActual}-02`, minutos: 330, origen: 'vuelo' },
    ])
    renderizar('/historial/v-1/editar')
    await screen.findByLabelText('Hora aterrizaje, horas')
    // 04:00 previas + 01:30 de este vuelo = 05:30 (61 %): ámbar, no 07:00 (77 %).
    const nota = await screen.findByRole('status', { name: 'Nota sobre límites de horas' })
    expect(nota).toHaveTextContent(
      'Ana Rojas llegaría al 61 % del límite del día (05:30 de 09:00 h).',
    )
  })

  it('un error de la base al guardar se muestra', async () => {
    renderizar('/historial/v-1/editar')
    await screen.findByLabelText('Hora aterrizaje, horas')
    controlSimulado.fallar('vuelos', 'update', errorPostgrest('42501'))
    guardarCambios()
    expect(
      await screen.findByText(/No tienes permiso para registrar este vuelo/),
    ).toBeInTheDocument()
  })

  it('si el update no afecta filas (RLS), dice que no tiene permiso', async () => {
    renderizar('/historial/v-1/editar')
    await screen.findByLabelText('Hora aterrizaje, horas')
    controlSimulado.vaciar('vuelos')
    guardarCambios()
    expect(
      await screen.findByText(/no existe o no tienes permiso para editarlo/),
    ).toBeInTheDocument()
  })
})

describe('Referencia horaria en el detalle y al editar', () => {
  it('el detalle muestra la referencia junto a cada hora; sin columna, cuenta como COL', async () => {
    renderizar('/historial/v-utc', 'director', {
      vuelos: [vuelo('v-utc', { destino: 'KMIA', referencia_horaria: 'UTC' })],
    })
    expect(await screen.findByText('UTC (Z)')).toBeInTheDocument()
    expect(screen.getByText('08:00 UTC')).toBeInTheDocument()
    expect(screen.getByText('09:25 UTC')).toBeInTheDocument()
  })

  it('un vuelo anterior a la columna se ve en COL', async () => {
    renderizar('/historial/v-1', 'director', { vuelos: [vuelo('v-1')] })
    expect(await screen.findByText('Hora local Colombia (COL)')).toBeInTheDocument()
    expect(screen.getByText('08:05 COL')).toBeInTheDocument()
  })

  it('al editar se conserva la referencia guardada aunque cambie la ruta, y se puede cambiar', async () => {
    renderizar('/historial/v-utc/editar', 'director', {
      vuelos: [vuelo('v-utc', { referencia_horaria: 'UTC' })],
    })
    const referencia = await screen.findByLabelText('Horas reportadas en')
    expect(referencia).toHaveValue('UTC')
    fireEvent.change(screen.getByLabelText('Destino'), { target: { value: 'SKRG' } })
    expect(referencia).toHaveValue('UTC')
    fireEvent.change(screen.getByLabelText('Hoja N°'), { target: { value: '9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('Vuelo actualizado correctamente.')).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')[0]).toMatchObject({
      destino: 'SKRG',
      referencia_horaria: 'UTC',
      hora_encendido: '08:00',
    })
  })
})

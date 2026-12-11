import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { fechaEnBogota } from '@/domain/tiempos'
import { ProveedorSesion, useSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { BUCKET_MANTENIMIENTO } from '../types'
import { ServiciosAeronavePage } from './ServiciosAeronavePage'
import { escribirTiempo, partesDelCampo, valorDelTiempo } from '@/test/tiempo'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const hoy = fechaEnBogota(new Date())

function ConSesionActiva({ children }: { children: ReactNode }) {
  const { estado } = useSesion()
  return estado === 'activa' ? children : null
}

function sembrar() {
  controlSimulado.sembrar('aeronaves', [
    {
      id: 'av-901',
      matricula: 'HK901',
      modelo: 'King Air',
      intervalo_servicio_min: 6000,
      horas_iniciales_min: 0,
      servicio_base_min: 0,
      servicio_base_inicial_min: 1800,
      activa: true,
    },
  ])
  // 120 h volados: con base 0 e intervalo de 100 h está vencido.
  controlSimulado.sembrar('aeronaves_minutos_vuelo', [
    { aeronave_id: 'av-901', minutos_vuelo: 7200 },
  ])
  controlSimulado.sembrar('servicios_mantenimiento', [
    {
      id: 's-viejo',
      aeronave_id: 'av-901',
      fecha: '2026-01-10',
      horas_aeronave_min: 3000,
      notas: 'Servicio de 50 h',
      tipo: 'servicio',
      created_at: '2026-01-10T10:00:00Z',
    },
    {
      id: 's-nuevo',
      aeronave_id: 'av-901',
      fecha: '2026-06-10',
      horas_aeronave_min: 6000,
      notas: null,
      tipo: 'ajuste',
      created_at: '2026-06-10T10:00:00Z',
    },
  ])
  controlSimulado.sembrar('adjuntos', [
    {
      id: 'a1',
      bucket: BUCKET_MANTENIMIENTO,
      servicio_id: 's-nuevo',
      vuelo_id: null,
      certificado_id: null,
      ruta: 's-nuevo/a1-informe.pdf',
      nombre_archivo: 'informe.pdf',
      tipo_mime: 'application/pdf',
      tamano_bytes: 10,
      created_at: '2026-06-10T10:00:00Z',
    },
  ])
}

function renderizar(rol: RolPrueba, aeronaveId = 'av-901') {
  controlSimulado.conSesion(rol)
  sembrar()
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const router = createMemoryRouter(
    [
      {
        path: '/mantenimiento/:aeronaveId',
        element: (
          <ConSesionActiva>
            <ServiciosAeronavePage />
          </ConSesionActiva>
        ),
      },
      { path: '/mantenimiento', element: <p>Flota</p> },
    ],
    { initialEntries: [`/mantenimiento/${aeronaveId}`] },
  )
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

const historial = () => screen.findByRole('table', { name: 'Servicios realizados' })

beforeEach(() => controlSimulado.reiniciar())

describe('Historial de servicios: lo que ve cada rol', () => {
  it('director: del más reciente al más antiguo, con documentos y acciones', async () => {
    renderizar('director')
    const t = await historial()
    const filas = within(t).getAllByRole('row').slice(1)
    expect(filas).toHaveLength(2)
    expect(filas[0]).toHaveTextContent('100:00')
    expect(filas[0]).toHaveTextContent('informe.pdf')
    expect(filas[1]).toHaveTextContent('50:00')
    expect(filas[1]).toHaveTextContent('Servicio de 50 h')
    expect(screen.getByRole('button', { name: 'Registrar servicio realizado' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Editar el servicio/ })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: /^Eliminar el servicio/ })).toHaveLength(2)
  })

  it('muestra el tipo de cada fila y permite filtrar servicios y ajustes manuales', async () => {
    renderizar('director')
    const filas = async () =>
      within(await historial())
        .getAllByRole('row')
        .slice(1)
    expect((await filas())[0]).toHaveTextContent('Ajuste manual')
    expect((await filas())[1]).toHaveTextContent('Servicio')

    const filtro = screen.getByLabelText('Mostrar')
    fireEvent.change(filtro, { target: { value: 'ajuste' } })
    expect(await filas()).toHaveLength(1)
    expect((await filas())[0]).toHaveTextContent('100:00')
    fireEvent.change(filtro, { target: { value: 'servicio' } })
    expect(await filas()).toHaveLength(1)
    expect((await filas())[0]).toHaveTextContent('50:00')
    // Filtrar no cambia cuál es el más reciente: eliminar el de 50 h no toca la base de servicio.
    fireEvent.click(screen.getByRole('button', { name: /^Eliminar el servicio/ }))
    expect(screen.getByRole('dialog')).toHaveTextContent('No es el más reciente')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    fireEvent.change(filtro, { target: { value: '' } })
    expect(await filas()).toHaveLength(2)
  })

  it('un documento archivado fuera de la app muestra su constancia (Fase 9.2d)', async () => {
    controlSimulado.sembrar('adjuntos_archivados', [
      {
        id: 'ar-1',
        vuelo_id: null,
        servicio_id: 's-viejo',
        certificado_id: null,
        nombre_archivo: 'orden-vieja.pdf',
        paquete_nombre: 'documentos-2026-01.zip',
        created_at: '2027-02-01T15:00:00Z',
      },
    ])
    renderizar('director')
    await historial()
    expect(
      await screen.findByRole('list', { name: 'Documentos archivados del 10/01/2026' }),
    ).toHaveTextContent(
      'orden-vieja.pdfDocumento archivado fuera de la app (paquete documentos-2026-01.zip, 01/02/2027)',
    )
    // El servicio con documento vigente sigue mostrándolo.
    expect(screen.getByRole('list', { name: 'Documentos del 10/06/2026' })).toHaveTextContent(
      'informe.pdf',
    )
  })

  it('piloto: solo lectura, sin acciones ni documentos', async () => {
    renderizar('piloto')
    const t = await historial()
    expect(within(t).getAllByRole('row')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Registrar servicio realizado' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Eliminar/ })).toBeNull()
    expect(screen.queryByText('informe.pdf')).toBeNull()
    expect(screen.getByText('Consulta en solo lectura.')).toBeInTheDocument()
  })

  it('admin también gestiona', async () => {
    renderizar('admin')
    await historial()
    expect(screen.getByRole('button', { name: 'Registrar servicio realizado' })).toBeInTheDocument()
  })

  it('aeronave inexistente', async () => {
    renderizar('director', 'no-existe')
    expect(await screen.findByText('No se encontró la aeronave.')).toBeInTheDocument()
  })

  it('error de la base al cargar', async () => {
    controlSimulado.fallar('servicios_mantenimiento', 'select', errorPostgrest('500', 'falló'))
    renderizar('director')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})

describe('Registrar un servicio', () => {
  it('trae la fecha de hoy y las horas actuales; guarda con documento', async () => {
    renderizar('director')
    await historial()
    fireEvent.click(screen.getByRole('button', { name: 'Registrar servicio realizado' }))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByLabelText('Fecha del servicio')).toHaveValue(hoy)
    expect(valorDelTiempo('Horas de la aeronave (HH:MM)', dialogo)).toBe('120:00')

    escribirTiempo('Horas de la aeronave (HH:MM)', '118:30', dialogo)
    fireEvent.change(within(dialogo).getByLabelText('Descripción / notas'), {
      target: { value: 'Revisión' },
    })
    const pdf = new File(['x'], 'orden.pdf', { type: 'application/pdf' })
    fireEvent.change(within(dialogo).getByLabelText('Documentos del servicio'), {
      target: { files: [pdf] },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar servicio' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const nuevo = controlSimulado
      .filas('servicios_mantenimiento')
      .find((s) => s.id !== 's-viejo' && s.id !== 's-nuevo')
    expect(nuevo).toMatchObject({
      aeronave_id: 'av-901',
      fecha: hoy,
      horas_aeronave_min: 7110,
      notas: 'Revisión',
    })
    const adjunto = controlSimulado.filas('adjuntos').find((a) => a.nombre_archivo === 'orden.pdf')
    expect(adjunto).toMatchObject({
      servicio_id: nuevo?.id,
      vuelo_id: null,
      bucket: BUCKET_MANTENIMIENTO,
    })
    expect(String(adjunto?.ruta).startsWith(`${nuevo?.id}/`)).toBe(true)
  })

  it('H-04: las horas escritas solo con números quedan en HH:MM y se guardan en minutos', async () => {
    renderizar('director')
    await historial()
    fireEvent.click(screen.getByRole('button', { name: 'Registrar servicio realizado' }))
    const dialogo = await screen.findByRole('dialog')
    const { horas } = partesDelCampo('Horas de la aeronave (HH:MM)', dialogo)
    expect(horas).toHaveAttribute('inputmode', 'numeric')
    escribirTiempo('Horas de la aeronave (HH:MM)', '11830', dialogo)
    expect(valorDelTiempo('Horas de la aeronave (HH:MM)', dialogo)).toBe('118:30')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar servicio' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(
      controlSimulado.filas('servicios_mantenimiento').map((s) => s.horas_aeronave_min),
    ).toContain(7110)
  })

  it('rechaza horas por encima de las totales, fecha futura y horas vacías', async () => {
    renderizar('director')
    await historial()
    fireEvent.click(screen.getByRole('button', { name: 'Registrar servicio realizado' }))
    const dialogo = await screen.findByRole('dialog')
    const guardar = () =>
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar servicio' }))

    escribirTiempo('Horas de la aeronave (HH:MM)', '999:00', dialogo)
    guardar()
    expect(
      await within(dialogo).findByText(/No pueden ser más que las horas totales/),
    ).toBeInTheDocument()

    escribirTiempo('Horas de la aeronave (HH:MM)', '', dialogo)
    guardar()
    expect(controlSimulado.filas('servicios_mantenimiento')).toHaveLength(2)

    fireEvent.change(within(dialogo).getByLabelText('Fecha del servicio'), {
      target: { value: '2999-01-01' },
    })
    guardar()
    expect(controlSimulado.filas('servicios_mantenimiento')).toHaveLength(2)
  })

  it('muestra el error del servidor dentro del diálogo', async () => {
    renderizar('director')
    await historial()
    controlSimulado.fallar('servicios_mantenimiento', 'insert', errorPostgrest('42501', 'no'))
    fireEvent.click(screen.getByRole('button', { name: 'Registrar servicio realizado' }))
    const dialogo = await screen.findByRole('dialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar servicio' }))
    expect(await within(dialogo).findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('Editar y eliminar', () => {
  it('edita notas y horas del servicio', async () => {
    renderizar('director')
    await historial()
    fireEvent.click(screen.getAllByRole('button', { name: /^Editar/ })[0])
    const dialogo = await screen.findByRole('dialog')
    expect(valorDelTiempo('Horas de la aeronave (HH:MM)', dialogo)).toBe('100:00')
    fireEvent.change(within(dialogo).getByLabelText('Descripción / notas'), {
      target: { value: 'Corregido' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(
      controlSimulado.filas('servicios_mantenimiento').find((s) => s.id === 's-nuevo'),
    ).toMatchObject({
      notas: 'Corregido',
    })
  })

  it('quita un documento existente al guardar', async () => {
    renderizar('director')
    await historial()
    fireEvent.click(screen.getAllByRole('button', { name: /^Editar/ })[0])
    const dialogo = await screen.findByRole('dialog')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Quitar informe.pdf' }))
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(controlSimulado.filas('adjuntos')).toHaveLength(0)
  })

  it('elimina con confirmación y explica qué pasa con la base de servicio', async () => {
    renderizar('director')
    await historial()
    const botones = screen.getAllByRole('button', { name: /^Eliminar el servicio/ })
    fireEvent.click(botones[0])
    const confirmacion = await screen.findByRole('dialog')
    expect(confirmacion).toHaveTextContent('Es el servicio más reciente')
    expect(confirmacion).toHaveTextContent('50:00')
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Eliminar' }))
    await waitFor(() =>
      expect(controlSimulado.filas('servicios_mantenimiento').map((s) => s.id)).toEqual([
        's-viejo',
      ]),
    )
    expect(await screen.findByText('Servicio eliminado.')).toBeInTheDocument()
  })

  it('al eliminar el único servicio avisa que la base vuelve a la base inicial', async () => {
    renderizar('director')
    await historial()
    fireEvent.click(screen.getAllByRole('button', { name: /^Eliminar el servicio/ })[0])
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Eliminar' }),
    )
    await waitFor(() => expect(controlSimulado.filas('servicios_mantenimiento')).toHaveLength(1))
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Eliminar el servicio/ })).toHaveLength(1),
    )
    fireEvent.click(screen.getByRole('button', { name: /^Eliminar el servicio/ }))
    const confirmacion = await screen.findByRole('dialog')
    expect(confirmacion).toHaveTextContent('Es el único servicio')
    expect(confirmacion).toHaveTextContent('vuelve a su base inicial (30:00)')
  })

  it('al eliminar uno que no es el más reciente avisa que la base no cambia', async () => {
    renderizar('director')
    await historial()
    fireEvent.click(screen.getAllByRole('button', { name: /^Eliminar el servicio/ })[1])
    expect(await screen.findByRole('dialog')).toHaveTextContent('la base de servicio no cambia')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(controlSimulado.filas('servicios_mantenimiento')).toHaveLength(2)
  })
})

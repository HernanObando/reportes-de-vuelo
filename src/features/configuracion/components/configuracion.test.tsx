import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { ConfiguracionPage } from './ConfiguracionPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// Quién entra a Configuración (solo admin) se prueba en src/app/acceso.test.tsx.
function renderizar(rol: RolPrueba = 'admin') {
  controlSimulado.conSesion(rol)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorSesion>
        <ProveedorAvisos>
          <ConfiguracionPage />
        </ProveedorAvisos>
      </ProveedorSesion>
    </QueryClientProvider>,
  )
}

const plantilla = (nombre: string) => screen.getByRole('group', { name: nombre })

beforeEach(() => controlSimulado.reiniciar())

describe('Datos de la compañía', () => {
  it('la primera vez propone los valores del prototipo y de las plantillas', async () => {
    renderizar()
    expect(await screen.findByLabelText('Nombre de la compañía')).toHaveValue('')
    expect(screen.getByLabelText('Ciudad')).toHaveValue('Bogotá D.C.')
    expect(screen.getByLabelText('Estadística mensual dirigida a')).toHaveValue(
      'Unidad Administrativa Especial de Aeronáutica Civil',
    )
    expect(within(plantilla('Control de vuelos')).getByLabelText('Código del formato')).toHaveValue(
      '4_XCL_AVI_BOG_COL_018',
    )
    expect(within(plantilla('Horas de vuelo')).getByLabelText('Código del formato')).toHaveValue(
      '4_XCL_AVI_COL_BOG_012',
    )
    expect(within(plantilla('Programación')).getByLabelText('Código del formato')).toHaveValue(
      '4_XCL_AVI_COL_BOG_011',
    )
    expect(within(plantilla('Programación')).getByLabelText('Revisión')).toHaveValue(
      'Rev. Original',
    )
    expect(within(plantilla('Programación')).getByLabelText('Fecha de revisión')).toHaveValue(
      'Abril de 2025',
    )
  })

  it('valida el nombre, la ciudad y los datos de las plantillas; al guardar crea la fila y luego la actualiza', async () => {
    renderizar()
    const horas = await screen.findByRole('group', { name: 'Horas de vuelo' })
    fireEvent.change(within(horas).getByLabelText('Revisión'), { target: { value: '  ' } })
    fireEvent.change(screen.getByLabelText('Ciudad'), { target: { value: '  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    expect(await screen.findByText('Escribe el nombre de la compañía.')).toBeInTheDocument()
    expect(screen.getByText('Escribe la ciudad.')).toBeInTheDocument()
    expect(within(horas).getByText('Escribe la revisión.')).toBeInTheDocument()
    expect(controlSimulado.filas('compania')).toEqual([])

    fireEvent.change(screen.getByLabelText('Nombre de la compañía'), {
      target: { value: 'Aerolínea de Prueba S.A.S.' },
    })
    fireEvent.change(screen.getByLabelText('Ciudad'), { target: { value: ' Bogotá D.C. ' } })
    // El nombre del director solo lo edita el director (Fase 9.3c): aquí es de solo lectura.
    expect(screen.getByLabelText('Nombre del Director de Operaciones')).toHaveAttribute('readonly')
    fireEvent.change(within(horas).getByLabelText('Revisión'), { target: { value: 'Rev. 1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    expect(await screen.findByText('Datos de la compañía guardados.')).toBeInTheDocument()
    expect(controlSimulado.filas('compania')).toEqual([
      expect.objectContaining({
        nombre: 'Aerolínea de Prueba S.A.S.',
        ciudad: 'Bogotá D.C.',
        direccion: null,
        revision_horas: 'Rev. 1',
      }),
    ])
    expect(controlSimulado.filas('compania')[0]).not.toHaveProperty('director_operaciones')

    // Segundo guardado: actualiza la misma fila (no crea otra).
    fireEvent.change(screen.getByLabelText('Página web (pie de página)'), {
      target: { value: 'www.ejemplo.co' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    await waitFor(() =>
      expect(controlSimulado.filas('compania')).toEqual([
        expect.objectContaining({ nombre: 'Aerolínea de Prueba S.A.S.', web: 'www.ejemplo.co' }),
      ]),
    )
  })

  it('muestra los datos guardados', async () => {
    controlSimulado.sembrar('compania', [
      {
        id: 'cia',
        nombre: 'Aerolínea de Prueba S.A.S.',
        direccion: null,
        web: null,
        ciudad: 'Medellín',
        director_operaciones: 'Juan Pérez',
        destinatario_estadistica: null,
        codigo_control_vuelos: 'CV-1',
        revision_control_vuelos: 'Rev. 3',
        fecha_revision_control_vuelos: 'Junio de 2026',
        codigo_horas: 'H-1',
        revision_horas: 'Rev. 1',
        fecha_revision_horas: 'Junio de 2026',
        codigo_programacion: 'P-1',
        revision_programacion: 'Rev. 1',
        fecha_revision_programacion: 'Junio de 2026',
      },
    ])
    renderizar()
    expect(await screen.findByLabelText('Nombre de la compañía')).toHaveValue(
      'Aerolínea de Prueba S.A.S.',
    )
    expect(screen.getByLabelText('Ciudad')).toHaveValue('Medellín')
    expect(within(plantilla('Control de vuelos')).getByLabelText('Revisión')).toHaveValue('Rev. 3')
  })

  it('con datos guardados, si se borra la ciudad no deja guardar hasta escribirla', async () => {
    controlSimulado.sembrar('compania', [
      {
        id: 'cia',
        nombre: 'Aerolínea de Prueba S.A.S.',
        direccion: null,
        web: null,
        ciudad: 'Bogotá D.C.',
        director_operaciones: null,
        destinatario_estadistica: null,
        codigo_control_vuelos: 'CV-1',
        revision_control_vuelos: 'Rev. 3',
        fecha_revision_control_vuelos: 'Junio de 2026',
        codigo_horas: 'H-1',
        revision_horas: 'Rev. 1',
        fecha_revision_horas: 'Junio de 2026',
        codigo_programacion: 'P-1',
        revision_programacion: 'Rev. 1',
        fecha_revision_programacion: 'Junio de 2026',
      },
    ])
    renderizar()
    expect(await screen.findByLabelText('Ciudad')).toHaveValue('Bogotá D.C.')
    fireEvent.change(screen.getByLabelText('Ciudad'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    expect(await screen.findByText('Escribe la ciudad.')).toBeInTheDocument()
    expect(controlSimulado.filas('compania')[0]).toMatchObject({ ciudad: 'Bogotá D.C.' })

    fireEvent.change(screen.getByLabelText('Ciudad'), { target: { value: 'Medellín' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    expect(await screen.findByText('Datos de la compañía guardados.')).toBeInTheDocument()
    expect(controlSimulado.filas('compania')).toEqual([
      expect.objectContaining({ id: 'cia', ciudad: 'Medellín' }),
    ])
  })

  it('el error del servidor se muestra en el formulario', async () => {
    controlSimulado.fallar('compania', 'insert', errorPostgrest('42501'))
    renderizar()
    fireEvent.change(await screen.findByLabelText('Nombre de la compañía'), {
      target: { value: 'Aerolínea' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Solo el administrador puede cambiar los datos de la compañía.',
    )
  })

  it('error al cargar: mensaje y Reintentar', async () => {
    controlSimulado.fallar('compania', 'select', errorPostgrest('', 'TypeError: Failed to fetch'))
    renderizar()
    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('No se pudieron cargar los datos de la compañía')
    fireEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByLabelText('Nombre de la compañía')).toBeInTheDocument()
  })
})

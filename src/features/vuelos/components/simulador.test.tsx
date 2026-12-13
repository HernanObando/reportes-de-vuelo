import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fechaEnBogota } from '@/domain/tiempos'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { escribirTiempo } from '@/test/tiempo'
import { BUCKET_SIMULADOR } from '../types'
import { VueloPage } from './VueloPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const hoy = fechaEnBogota(new Date())

function sembrar() {
  controlSimulado.sembrar('tripulantes_directorio', [
    { id: 't-piloto', nombre: 'Prueba Piloto', cargo: 'piloto', activo: true },
    { id: 't-ana', nombre: 'Ana Rojas', cargo: 'piloto', activo: true },
    { id: 't-beto', nombre: 'Beto Díaz', cargo: 'copiloto', activo: true },
    { id: 't-inactivo', nombre: 'Inés Inactiva', cargo: 'piloto', activo: false },
    { id: 't-oscar', nombre: 'Oscar Operador', cargo: 'operador', activo: true },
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
  ])
  controlSimulado.sembrar('aeropuertos', [
    { id: 'ap-skar', codigo_oaci: 'SKAR', descripcion: 'El Edén, Armenia', activo: true },
  ])
}

function renderizar(rol: RolPrueba = 'director') {
  sembrar()
  controlSimulado.conSesion(rol)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <ProveedorSesion>
          <VueloPage />
        </ProveedorSesion>
      </ProveedorAvisos>
    </QueryClientProvider>,
  )
}

const seccion = () => screen.getByRole('region', { name: 'Simulador' })
const formulario = (nombre = 'Reportar simulador') => screen.getByRole('form', { name: nombre })
const pdf = (nombre = 'certificado.pdf') => new File(['x'], nombre, { type: 'application/pdf' })

async function abrirFormulario() {
  fireEvent.click(await screen.findByRole('button', { name: 'Reportar simulador' }))
  return formulario()
}

function llenar(f: HTMLElement, { tripulante = 't-ana', archivo = pdf() as File | null } = {}) {
  if (tripulante) {
    fireEvent.change(within(f).getByLabelText('Tripulante'), { target: { value: tripulante } })
  }
  fireEvent.change(within(f).getByLabelText('Fecha de la sesión'), {
    target: { value: '2026-12-10' },
  })
  escribirTiempo('Tiempo de simulador', '0130', f)
  fireEvent.change(within(f).getByLabelText('Descripción (va en Etapas, opcional)'), {
    target: { value: 'C208' },
  })
  if (archivo) {
    fireEvent.change(within(f).getByLabelText('Certificado del simulador'), {
      target: { files: [archivo] },
    })
  }
}

function sembrarSesion() {
  controlSimulado.sembrar('sesiones_simulador', [
    { id: 'sim-1', tripulante_id: 't-ana', fecha: '2026-12-05', tiempo_min: 60, equipo: 'PA31' },
  ])
  controlSimulado.sembrar('adjuntos', [
    {
      id: 'adj-1',
      sesion_simulador_id: 'sim-1',
      bucket: BUCKET_SIMULADOR,
      ruta: 'sim-1/viejo.pdf',
      nombre_archivo: 'viejo.pdf',
    },
  ])
  controlSimulado.sembrarArchivos(BUCKET_SIMULADOR, ['sim-1/viejo.pdf'])
}

beforeEach(() => controlSimulado.reiniciar())

describe('Simulador en la página Vuelo', () => {
  it('explica que solo va en la bitácora y lista vacía', async () => {
    renderizar()
    expect(await screen.findByText('No hay sesiones de simulador registradas.')).toBeInTheDocument()
    expect(seccion()).toHaveTextContent(
      'No cuentan en horas de vuelo, control de horas, alertas, fatiga, indicadores ni certificados de horas.',
    )
  })

  it('el director elige el tripulante (solo pilotos y copilotos activos) y reporta con certificado', async () => {
    renderizar()
    const f = await abrirFormulario()
    const opciones = within(within(f).getByLabelText('Tripulante'))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(opciones).toEqual(['(Elige)', 'Ana Rojas', 'Beto Díaz', 'Prueba Piloto'])
    expect(within(f).getByLabelText('Fecha de la sesión')).toHaveValue(hoy)
    llenar(f)
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar sesión' }))
    expect(await screen.findByText('Sesión de simulador registrada.')).toBeInTheDocument()

    const [sesion] = controlSimulado.filas('sesiones_simulador')
    expect(sesion).toMatchObject({
      tripulante_id: 't-ana',
      fecha: '2026-12-10',
      tiempo_min: 90,
      equipo: 'C208',
    })
    const [adjunto] = controlSimulado.filas('adjuntos')
    expect(adjunto).toMatchObject({
      bucket: BUCKET_SIMULADOR,
      sesion_simulador_id: sesion.id,
      vuelo_id: null,
      certificado_id: null,
      servicio_id: null,
      nombre_archivo: 'certificado.pdf',
    })
    expect(String(adjunto.ruta).startsWith(`${sesion.id}/`)).toBe(true)
    expect(controlSimulado.archivos(BUCKET_SIMULADOR)).toEqual([adjunto.ruta])
    // El formulario se cierra y la sesión aparece en la lista.
    const tabla = await within(seccion()).findByRole('region', { name: 'Sesiones de simulador' })
    expect(within(tabla).getAllByRole('row')[1]).toHaveTextContent(
      '10/12/2026Ana RojasC20801:30Ver',
    )
  })

  it('sin certificado ni tiempo no guarda y dice qué falta (la descripción es opcional)', async () => {
    renderizar()
    const f = await abrirFormulario()
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar sesión' }))
    expect(await within(f).findByText('Elige el tripulante.')).toBeInTheDocument()
    expect(within(f).getByText('Escribe el tiempo de la sesión (HH:MM).')).toBeInTheDocument()
    expect(
      within(f).queryByText(/Escribe la descripción del simulador/),
    ).not.toBeInTheDocument()
    expect(
      within(f).getByText('Adjunta el certificado de la sesión (PDF, JPG o PNG).'),
    ).toBeInTheDocument()
    expect(within(f).getByText(/Obligatorio\./)).toBeInTheDocument()
    expect(controlSimulado.filas('sesiones_simulador')).toHaveLength(0)
    fireEvent.click(within(f).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('form', { name: 'Reportar simulador' })).not.toBeInTheDocument()
  })

  it('sin descripción (opcional) guarda con equipo null', async () => {
    renderizar()
    const f = await abrirFormulario()
    fireEvent.change(within(f).getByLabelText('Tripulante'), { target: { value: 't-ana' } })
    fireEvent.change(within(f).getByLabelText('Fecha de la sesión'), {
      target: { value: '2026-12-10' },
    })
    escribirTiempo('Tiempo de simulador', '0130', f)
    fireEvent.change(within(f).getByLabelText('Certificado del simulador'), {
      target: { files: [pdf()] },
    })
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar sesión' }))
    expect(await screen.findByText('Sesión de simulador registrada.')).toBeInTheDocument()
    const [sesion] = controlSimulado.filas('sesiones_simulador')
    expect(sesion.equipo).toBeNull()
  })

  it('un solo certificado: elegir otro reemplaza al anterior', async () => {
    renderizar()
    const f = await abrirFormulario()
    const campo = within(f).getByLabelText('Certificado del simulador')
    expect(campo).not.toHaveAttribute('multiple')
    fireEvent.change(campo, { target: { files: [pdf('a.pdf')] } })
    fireEvent.change(campo, { target: { files: [pdf('b.pdf')] } })
    const lista = within(f).getByRole('list', { name: 'Archivos para adjuntar' })
    expect(lista).toHaveTextContent('b.pdf')
    expect(lista).not.toHaveTextContent('a.pdf')
  })

  it('el piloto queda fijo como tripulante y no puede editar ni eliminar', async () => {
    sembrarSesion()
    renderizar('piloto')
    const f = await abrirFormulario()
    const tripulante = within(f).getByLabelText('Tripulante')
    expect(tripulante).toBeDisabled()
    expect(tripulante).toHaveValue('t-piloto')
    llenar(f, { tripulante: '' })
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar sesión' }))
    expect(await screen.findByText('Sesión de simulador registrada.')).toBeInTheDocument()
    expect(controlSimulado.filas('sesiones_simulador')[1]).toMatchObject({
      tripulante_id: 't-piloto',
    })
    expect(screen.queryByRole('button', { name: /^Editar sesión/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Eliminar sesión/ })).not.toBeInTheDocument()
  })

  it('si el certificado no sube, el director no deja la sesión sin certificado', async () => {
    renderizar()
    const f = await abrirFormulario()
    llenar(f)
    controlSimulado.fallarStorage(BUCKET_SIMULADOR, 'upload', {
      name: 'StorageApiError',
      message: 'falla',
      status: 500,
      statusCode: '500',
    })
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar sesión' }))
    expect(
      await within(f).findByText(/No se guardó la sesión porque no se pudo subir el certificado/),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('sesiones_simulador')).toHaveLength(0)
  })

  it('si no se puede deshacer, avisa que la sesión quedó sin certificado', async () => {
    renderizar()
    const f = await abrirFormulario()
    llenar(f)
    controlSimulado.fallarStorage(BUCKET_SIMULADOR, 'upload', {
      name: 'StorageApiError',
      message: 'falla',
      status: 500,
      statusCode: '500',
    })
    controlSimulado.fallar('sesiones_simulador', 'delete', errorPostgrest('42501'))
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar sesión' }))
    expect(
      await within(f).findByText(/La sesión quedó guardada sin certificado: .*Pide al director/),
    ).toBeInTheDocument()
    expect(await within(seccion()).findByText('Sin certificado')).toBeInTheDocument()
  })

  it('un error de permisos al guardar se muestra', async () => {
    renderizar()
    const f = await abrirFormulario()
    llenar(f)
    controlSimulado.fallar('sesiones_simulador', 'insert', errorPostgrest('42501'))
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar sesión' }))
    expect(
      await within(f).findByText('Solo puedes reportar tus propias sesiones de simulador.'),
    ).toBeInTheDocument()
  })

  it('el director edita la sesión y cambia el certificado (se quita el anterior)', async () => {
    sembrarSesion()
    renderizar()
    fireEvent.click(await screen.findByRole('button', { name: 'Editar sesión del 05/12/2026' }))
    const f = formulario('Editar sesión de simulador')
    expect(within(f).getByLabelText('Descripción (va en Etapas, opcional)')).toHaveValue('PA31')
    fireEvent.change(within(f).getByLabelText('Descripción (va en Etapas, opcional)'), {
      target: { value: 'C208' },
    })
    fireEvent.change(within(f).getByLabelText('Cambiar certificado'), {
      target: { files: [pdf('nuevo.pdf')] },
    })
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar cambios de la sesión' }))
    expect(await screen.findByText('Sesión de simulador actualizada.')).toBeInTheDocument()
    expect(controlSimulado.filas('sesiones_simulador')[0]).toMatchObject({
      equipo: 'C208',
      tiempo_min: 60,
    })
    const adjuntos = controlSimulado.filas('adjuntos')
    expect(adjuntos.map((a) => a.nombre_archivo)).toEqual(['nuevo.pdf'])
    expect(controlSimulado.archivos(BUCKET_SIMULADOR)).toEqual([adjuntos[0].ruta])
  })

  it('al editar sin elegir certificado se conserva el que tiene', async () => {
    sembrarSesion()
    renderizar()
    fireEvent.click(await screen.findByRole('button', { name: 'Editar sesión del 05/12/2026' }))
    const f = formulario('Editar sesión de simulador')
    expect(within(f).getByText(/Opcional\./)).toBeInTheDocument()
    escribirTiempo('Tiempo de simulador', '0200', f)
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar cambios de la sesión' }))
    expect(await screen.findByText('Sesión de simulador actualizada.')).toBeInTheDocument()
    expect(controlSimulado.filas('sesiones_simulador')[0]).toMatchObject({ tiempo_min: 120 })
    expect(controlSimulado.filas('adjuntos')).toHaveLength(1)
  })

  it('el director elimina la sesión con su certificado, después de confirmar', async () => {
    sembrarSesion()
    renderizar()
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar sesión del 05/12/2026' }))
    const dialogo = screen.getByRole('dialog', { name: 'Eliminar sesión de simulador' })
    expect(dialogo).toHaveTextContent('05/12/2026 de Ana Rojas (PA31)')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar sesión' }))
    expect(await screen.findByText('Sesión de simulador eliminada.')).toBeInTheDocument()
    expect(controlSimulado.filas('sesiones_simulador')).toHaveLength(0)
    expect(controlSimulado.archivos(BUCKET_SIMULADOR)).toEqual([])
  })

  it('«Ver» pide la URL temporal del certificado', async () => {
    sembrarSesion()
    renderizar()
    const ventana = { opener: {}, location: { href: '' }, close: vi.fn() }
    const abrir = vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window)
    fireEvent.click(await screen.findByRole('button', { name: 'Ver viejo.pdf' }))
    await waitFor(() => expect(ventana.location.href).not.toBe(''))
    expect(ventana.location.href).toContain('sim-1/viejo.pdf')
    abrir.mockRestore()
  })
})

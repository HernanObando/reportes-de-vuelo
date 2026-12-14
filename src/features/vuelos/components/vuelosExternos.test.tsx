import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { escribirTiempo } from '@/test/tiempo'
import { BUCKET_VUELOS_EXTERNOS } from '../types'
import { VueloPage } from './VueloPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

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

const seccion = () => screen.getByRole('region', { name: 'Vuelos externos' })
const formulario = (nombre = 'Registrar vuelo externo') =>
  screen.getByRole('form', { name: nombre })
const pdf = (nombre = 'soporte.pdf') => new File(['x'], nombre, { type: 'application/pdf' })

async function abrirFormulario() {
  fireEvent.click(await screen.findByRole('button', { name: 'Registrar vuelo externo' }))
  return formulario()
}

const texto = (f: HTMLElement, etiqueta: string, valor: string) =>
  fireEvent.change(within(f).getByLabelText(etiqueta), { target: { value: valor } })

function llenar(f: HTMLElement, { tripulante = 't-ana', archivo = null as File | null } = {}) {
  if (tripulante) texto(f, 'Tripulante', tripulante)
  texto(f, 'Fecha del vuelo', '2026-12-10')
  texto(f, 'Compañía u operador', 'Aerotaxi del Sur')
  texto(f, 'Cargo en ese vuelo', 'autonomo')
  texto(f, 'Marca', 'Cessna')
  texto(f, 'Clase', 'Mono')
  texto(f, 'Tipo', 'C208')
  texto(f, 'Matrícula', 'hk7000')
  texto(f, 'Motor (opcional)', 'PT6A')
  texto(f, 'H.P. (opcional)', '675')
  texto(f, 'Origen (OACI)', 'skbo')
  texto(f, 'Destino (OACI)', 'SKRG')
  texto(f, 'Horas reportadas en', 'COL')
  escribirTiempo('Hora encendido', '1730', f)
  escribirTiempo('Hora apagado', '1900', f)
  escribirTiempo('Tiempo instrumentos (HH:MM)', '0020', f)
  if (archivo) {
    fireEvent.change(within(f).getByLabelText('Soporte del vuelo (opcional)'), {
      target: { files: [archivo] },
    })
  }
}

function sembrarVuelo() {
  controlSimulado.sembrar('vuelos_externos', [
    {
      id: 'ext-1',
      tripulante_id: 't-ana',
      fecha: '2026-12-05',
      aeronave_marca: 'Piper',
      aeronave_clase: 'Bimo',
      aeronave_tipo: 'PA31',
      matricula: 'HK5555',
      aeronave_motor: null,
      aeronave_hp: null,
      origen: 'SKBO',
      destino: 'SKCL',
      compania: 'Aerovías Ejemplo',
      cargo: 'copiloto',
      referencia_horaria: 'UTC',
      hora_encendido: '13:00:00',
      hora_apagado: '14:00:00',
      tiempo_total_min: 60,
      tiempo_instrumentos_min: null,
    },
  ])
  controlSimulado.sembrar('adjuntos', [
    {
      id: 'adj-1',
      vuelo_externo_id: 'ext-1',
      bucket: BUCKET_VUELOS_EXTERNOS,
      ruta: 'ext-1/viejo.pdf',
      nombre_archivo: 'viejo.pdf',
    },
  ])
  controlSimulado.sembrarArchivos(BUCKET_VUELOS_EXTERNOS, ['ext-1/viejo.pdf'])
}

beforeEach(() => controlSimulado.reiniciar())

describe('Vuelos externos en la página Vuelo', () => {
  it('explica dónde cuentan y dónde no, con la lista vacía', async () => {
    renderizar()
    expect(await screen.findByText('No hay vuelos externos registrados.')).toBeInTheDocument()
    expect(seccion()).toHaveTextContent('cuentan en sus horas, alertas y límites de fatiga')
    expect(seccion()).toHaveTextContent('No entran en los reportes de la Aerocivil, el Historial')
  })

  it('el director elige el tripulante y registra el vuelo con su soporte', async () => {
    renderizar()
    const f = await abrirFormulario()
    const opciones = within(within(f).getByLabelText('Tripulante'))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(opciones).toEqual(['(Elige)', 'Ana Rojas', 'Beto Díaz', 'Prueba Piloto'])
    // Sin referencia preseleccionada, como en «Registrar vuelo».
    expect(within(f).getByLabelText('Horas reportadas en')).toHaveValue('')
    llenar(f, { archivo: pdf() })
    expect(within(f).getByTestId('calculo-tiempo-externo')).toHaveTextContent('Tiempo total: 01:30')
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar vuelo externo' }))
    expect(await screen.findByText('Vuelo externo registrado.')).toBeInTheDocument()

    const [vuelo] = controlSimulado.filas('vuelos_externos')
    expect(vuelo).toMatchObject({
      tripulante_id: 't-ana',
      fecha: '2026-12-10',
      aeronave_marca: 'Cessna',
      aeronave_clase: 'Mono',
      aeronave_tipo: 'C208',
      matricula: 'HK7000',
      aeronave_motor: 'PT6A',
      aeronave_hp: 675,
      origen: 'SKBO',
      destino: 'SKRG',
      compania: 'Aerotaxi del Sur',
      cargo: 'autonomo',
      referencia_horaria: 'COL',
      hora_encendido: '17:30',
      hora_apagado: '19:00',
      tiempo_total_min: 90,
      tiempo_instrumentos_min: 20,
    })
    const [adjunto] = controlSimulado.filas('adjuntos')
    expect(adjunto).toMatchObject({
      bucket: BUCKET_VUELOS_EXTERNOS,
      vuelo_externo_id: vuelo.id,
      vuelo_id: null,
      sesion_simulador_id: null,
      nombre_archivo: 'soporte.pdf',
    })
    expect(String(adjunto.ruta).startsWith(`${vuelo.id}/`)).toBe(true)
    const tabla = await within(seccion()).findByRole('table', {
      name: 'Vuelos externos registrados',
    })
    expect(tabla).toHaveTextContent('HK7000 · C208')
    expect(tabla).toHaveTextContent('Autónomo (piloto al mando)')
  })

  it('el soporte es opcional', async () => {
    renderizar()
    const f = await abrirFormulario()
    llenar(f)
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar vuelo externo' }))
    expect(await screen.findByText('Vuelo externo registrado.')).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos_externos')).toHaveLength(1)
    expect(controlSimulado.filas('adjuntos')).toHaveLength(0)
    expect(await within(seccion()).findByText('Sin soporte')).toBeInTheDocument()
  })

  it('sin compañía, cargo ni referencia no guarda y dice qué falta', async () => {
    renderizar()
    const f = await abrirFormulario()
    llenar(f)
    texto(f, 'Compañía u operador', '')
    texto(f, 'Cargo en ese vuelo', '')
    texto(f, 'Horas reportadas en', '')
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar vuelo externo' }))
    expect(
      await within(f).findByText('Escribe la compañía u operador del vuelo.'),
    ).toBeInTheDocument()
    expect(within(f).getByText('Escoge tu cargo en ese vuelo.')).toBeInTheDocument()
    expect(within(f).getByText('Escoge si las horas son locales (COL) o UTC')).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos_externos')).toHaveLength(0)
  })

  it('el piloto queda fijo como tripulante y no puede corregir ni eliminar', async () => {
    sembrarVuelo()
    renderizar('piloto')
    const f = await abrirFormulario()
    const tripulante = within(f).getByLabelText('Tripulante')
    expect(tripulante).toBeDisabled()
    expect(tripulante).toHaveValue('t-piloto')
    llenar(f, { tripulante: '' })
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar vuelo externo' }))
    expect(await screen.findByText('Vuelo externo registrado.')).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos_externos')[1]).toMatchObject({ tripulante_id: 't-piloto' })
    expect(
      screen.queryByRole('button', { name: /^Corregir vuelo externo/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^Eliminar vuelo externo/ }),
    ).not.toBeInTheDocument()
  })

  it('si el soporte no sube, el vuelo queda guardado sin soporte y lo dice', async () => {
    renderizar()
    const f = await abrirFormulario()
    llenar(f, { archivo: pdf() })
    controlSimulado.fallarStorage(BUCKET_VUELOS_EXTERNOS, 'upload', {
      name: 'StorageApiError',
      message: 'falla',
      status: 500,
      statusCode: '500',
    })
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar vuelo externo' }))
    expect(
      await within(f).findByText(/El vuelo externo quedó guardado sin soporte/),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos_externos')).toHaveLength(1)
    expect(await within(seccion()).findByText('Sin soporte')).toBeInTheDocument()
  })

  it('un archivo que no es PDF, JPG ni PNG no se guarda', async () => {
    renderizar()
    const f = await abrirFormulario()
    llenar(f)
    fireEvent.change(within(f).getByLabelText('Soporte del vuelo (opcional)'), {
      target: { files: [new File(['x'], 'nota.txt', { type: 'text/plain' })] },
    })
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar vuelo externo' }))
    expect(await screen.findByText('Vuelo externo registrado.')).toBeInTheDocument()
    // El selector rechaza el archivo antes de enviarlo: se guarda sin soporte.
    expect(controlSimulado.filas('adjuntos')).toHaveLength(0)
  })

  it('un error de permisos al guardar se muestra', async () => {
    renderizar()
    const f = await abrirFormulario()
    llenar(f)
    controlSimulado.fallar('vuelos_externos', 'insert', errorPostgrest('42501'))
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar vuelo externo' }))
    expect(
      await within(f).findByText('Solo puedes registrar tus propios vuelos externos.'),
    ).toBeInTheDocument()
  })

  it('el director corrige el vuelo y cambia el soporte (se quita el anterior)', async () => {
    sembrarVuelo()
    renderizar()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Corregir vuelo externo del 05/12/2026 (HK5555)' }),
    )
    const f = formulario('Corregir vuelo externo')
    expect(within(f).getByLabelText('Compañía u operador')).toHaveValue('Aerovías Ejemplo')
    expect(within(f).getByLabelText('Horas reportadas en')).toHaveValue('UTC')
    expect(within(f).getByLabelText('Hora encendido, horas')).toHaveAccessibleDescription(/UTC/)
    texto(f, 'Cargo en ese vuelo', 'entrenamiento')
    fireEvent.change(within(f).getByLabelText('Cambiar soporte (opcional)'), {
      target: { files: [pdf('nuevo.pdf')] },
    })
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar corrección' }))
    expect(await screen.findByText('Vuelo externo corregido.')).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos_externos')[0]).toMatchObject({
      cargo: 'entrenamiento',
      referencia_horaria: 'UTC',
      hora_encendido: '13:00',
      tiempo_total_min: 60,
    })
    const adjuntos = controlSimulado.filas('adjuntos')
    expect(adjuntos.map((a) => a.nombre_archivo)).toEqual(['nuevo.pdf'])
    expect(controlSimulado.archivos(BUCKET_VUELOS_EXTERNOS)).toEqual([adjuntos[0].ruta])
  })

  it('al corregir sin elegir soporte se conserva el que tiene', async () => {
    sembrarVuelo()
    renderizar()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Corregir vuelo externo del 05/12/2026 (HK5555)' }),
    )
    const f = formulario('Corregir vuelo externo')
    escribirTiempo('Hora apagado', '1430', f)
    fireEvent.click(within(f).getByRole('button', { name: 'Guardar corrección' }))
    expect(await screen.findByText('Vuelo externo corregido.')).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos_externos')[0]).toMatchObject({ tiempo_total_min: 90 })
    expect(controlSimulado.filas('adjuntos')).toHaveLength(1)
  })

  it('el director elimina el vuelo con su soporte, después de confirmar', async () => {
    sembrarVuelo()
    renderizar()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Eliminar vuelo externo del 05/12/2026 (HK5555)' }),
    )
    const dialogo = screen.getByRole('dialog', { name: 'Eliminar vuelo externo' })
    expect(dialogo).toHaveTextContent('05/12/2026 de Ana Rojas (HK5555, Aerovías Ejemplo)')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar vuelo externo' }))
    expect(await screen.findByText('Vuelo externo eliminado.')).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos_externos')).toHaveLength(0)
    expect(controlSimulado.archivos(BUCKET_VUELOS_EXTERNOS)).toEqual([])
  })

  it('«Ver» pide la URL temporal del soporte', async () => {
    sembrarVuelo()
    renderizar()
    const ventana = { opener: {}, location: { href: '' }, close: vi.fn() }
    const abrir = vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window)
    fireEvent.click(await screen.findByRole('button', { name: 'Ver viejo.pdf' }))
    await waitFor(() => expect(ventana.location.href).not.toBe(''))
    expect(ventana.location.href).toContain('ext-1/viejo.pdf')
    abrir.mockRestore()
  })
})

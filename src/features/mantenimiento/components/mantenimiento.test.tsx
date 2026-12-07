import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { fechaEnBogota } from '@/domain/tiempos'
import { ProveedorSesion, useSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { duracionParaMostrar, textoEstado } from './formato'
import { MantenimientoPage } from './MantenimientoPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

/** Como RequiereSesion: la página se muestra con la sesión y el perfil ya cargados. */
function ConSesionActiva({ children }: { children: ReactNode }) {
  const { estado } = useSesion()
  return estado === 'activa' ? children : null
}

function renderizar(rol: RolPrueba) {
  controlSimulado.conSesion(rol)
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <MemoryRouter>
      <QueryClientProvider client={cliente}>
        <ProveedorAvisos>
          <ProveedorSesion>
            <ConSesionActiva>
              <MantenimientoPage />
            </ConSesionActiva>
          </ProveedorSesion>
        </ProveedorAvisos>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

function sembrarFlota() {
  controlSimulado.sembrar('aeronaves', [
    {
      id: 'av-5094',
      matricula: 'HK5094',
      modelo: 'King Air B200',
      intervalo_servicio_min: 6000,
      horas_iniciales_min: 75030,
      servicio_base_min: 75030,
      activa: true,
    },
    {
      id: 'av-1111',
      matricula: 'HK1111',
      modelo: null,
      intervalo_servicio_min: 3000,
      horas_iniciales_min: 5000,
      servicio_base_min: 1000,
      activa: true,
    },
    {
      id: 'av-2222',
      matricula: 'HK2222',
      modelo: 'Cessna 208',
      intervalo_servicio_min: 3000,
      horas_iniciales_min: 0,
      servicio_base_min: 0,
      activa: false,
    },
  ])
  controlSimulado.sembrar('aeronaves_minutos_vuelo', [
    { aeronave_id: 'av-5094', minutos_vuelo: 5500 },
  ])
}

const fila = (matricula: string) =>
  within(screen.getByRole('table', { name: 'Flota' }))
    .getAllByRole('row')
    .find((f) => f.textContent?.startsWith(matricula)) as HTMLElement

/** Texto de las 6 primeras celdas (sin Acciones). La insignia lleva su símbolo delante. */
const celdas = (matricula: string) =>
  within(fila(matricula))
    .getAllByRole('cell')
    .slice(0, 6)
    .map((c) => c.textContent)

beforeEach(() => controlSimulado.reiniciar())

describe('Flota: lo que ve cada rol', () => {
  it('piloto: la flota y su estado en solo lectura, sin botones', async () => {
    sembrarFlota()
    renderizar('piloto')
    const tabla = await screen.findByRole('table', { name: 'Flota' })
    expect(
      within(tabla)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual([
      'Matrícula',
      'Modelo',
      'Servicio cada',
      'Horas totales',
      'Desde el último servicio',
      'Estado',
      'Servicios',
    ])
    // HK5094: 1250:30 iniciales + 91:40 de vuelo = 1342:10; 91:40 desde el servicio de 100 h.
    expect(celdas('HK5094')).toEqual([
      'HK5094',
      'King Air B200',
      '100 h',
      '1342:10',
      '91:40',
      '!Servicio próximo · faltan 8:20',
    ])
    expect(celdas('HK1111')).toEqual([
      'HK1111',
      '—',
      '50 h',
      '83:20',
      '66:40',
      '✕Vencido por 16:40',
    ])
    expect(celdas('HK2222')[5]).toBe('•Inactiva')
    expect(screen.getByText(/Consulta en solo lectura\./)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('director: edita, pero no agrega ni elimina', async () => {
    sembrarFlota()
    renderizar('director')
    expect(await screen.findByRole('button', { name: 'Editar HK5094' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Nueva aeronave' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Eliminar/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Consulta en solo lectura/)).not.toBeInTheDocument()
  })

  it('admin: agrega, edita y elimina', async () => {
    sembrarFlota()
    renderizar('admin')
    expect(await screen.findByRole('button', { name: 'Editar HK5094' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Eliminar HK5094' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ Nueva aeronave' })).toBeInTheDocument()
  })

  it('sin aeronaves: el piloto ve que las agrega el admin; el admin ve el botón', async () => {
    renderizar('piloto')
    expect(await screen.findByText('Aún no hay aeronaves registradas.')).toBeInTheDocument()
    expect(screen.getByText('El administrador las agrega.')).toBeInTheDocument()
  })

  it('error al cargar: mensaje y Reintentar', async () => {
    controlSimulado.fallar('aeronaves', 'select', errorPostgrest('', 'TypeError: Failed to fetch'))
    renderizar('piloto')
    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('No se pudo cargar la flota')
    expect(alerta).toHaveTextContent('No hay conexión con el servidor.')
    fireEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Aún no hay aeronaves registradas.')).toBeInTheDocument()
  })
})

describe('Crear, editar y eliminar', () => {
  it('admin crea una aeronave: valida H:MM y que el servicio no supere las horas totales', async () => {
    renderizar('admin')
    fireEvent.click(await screen.findByRole('button', { name: '+ Nueva aeronave' }))
    const dialogo = screen.getByRole('dialog', { name: 'Nueva aeronave' })

    fireEvent.change(within(dialogo).getByLabelText('Horas iniciales (H:MM)'), {
      target: { value: '12.5' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(await within(dialogo).findByText('Escribe la matrícula.')).toBeInTheDocument()
    expect(
      within(dialogo).getByText('Elige cada cuántas horas es el servicio.'),
    ).toBeInTheDocument()
    expect(
      within(dialogo).getByText('Escribe las horas en formato H:MM (ej. 1250:30).'),
    ).toBeInTheDocument()

    fireEvent.change(within(dialogo).getByLabelText('Matrícula'), { target: { value: 'hk-900' } })
    fireEvent.change(within(dialogo).getByLabelText('Modelo'), { target: { value: 'B200' } })
    fireEvent.change(within(dialogo).getByLabelText('Servicio cada'), {
      target: { value: '6000' },
    })
    fireEvent.change(within(dialogo).getByLabelText('Horas iniciales (H:MM)'), {
      target: { value: '1250:30' },
    })
    fireEvent.change(within(dialogo).getByLabelText('Horas al último servicio (H:MM)'), {
      target: { value: '130000' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(
      await within(dialogo).findByText(
        'No pueden ser más que las horas totales de la aeronave (1250:30).',
      ),
    ).toBeInTheDocument()

    fireEvent.change(within(dialogo).getByLabelText('Horas al último servicio (H:MM)'), {
      target: { value: '1200:00' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByText('Aeronave agregada.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByRole('table', { name: 'Flota' })).toBeInTheDocument()
    expect(celdas('HK-900')).toEqual([
      'HK-900',
      'B200',
      '100 h',
      '1250:30',
      '50:30',
      '✓Al día · faltan 49:30',
    ])
    expect(controlSimulado.filas('aeronaves')).toEqual([
      expect.objectContaining({
        matricula: 'HK-900',
        horas_iniciales_min: 75030,
        servicio_base_min: 72000,
        activa: true,
      }),
    ])
  })

  it('director edita las horas: el formulario trae los valores en H:MM y la tabla se actualiza', async () => {
    sembrarFlota()
    renderizar('director')
    fireEvent.click(await screen.findByRole('button', { name: 'Editar HK5094' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar aeronave HK5094' })
    expect(within(dialogo).getByLabelText('Horas iniciales (H:MM)')).toHaveValue('1250:30')
    expect(within(dialogo).getByLabelText('Servicio cada')).toHaveValue('6000')
    await waitFor(() =>
      expect(
        within(dialogo).getByLabelText('Horas al último servicio (H:MM)'),
      ).toHaveAccessibleDescription('Horas totales actuales: 1342:10'),
    )

    fireEvent.change(within(dialogo).getByLabelText('Horas al último servicio (H:MM)'), {
      target: { value: '1340:00' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Aeronave actualizada.')).toBeInTheDocument()
    await waitFor(() => expect(fila('HK5094')).toHaveTextContent('Al día · faltan 97:50'))
    expect(controlSimulado.filas('aeronaves').find((a) => a.id === 'av-5094')).toMatchObject({
      servicio_base_min: 80400,
    })
  })

  it('con servicios registrados, «Horas al último servicio» es de solo lectura', async () => {
    sembrarFlota()
    controlSimulado.sembrar('servicios_mantenimiento', [
      { id: 's-1', aeronave_id: 'av-5094', fecha: '2026-06-01', horas_aeronave_min: 75030 },
    ])
    renderizar('director')
    fireEvent.click(await screen.findByRole('button', { name: 'Editar HK5094' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar aeronave HK5094' })
    const campo = within(dialogo).getByLabelText('Horas al último servicio (H:MM)')
    await waitFor(() =>
      expect(campo).toHaveAccessibleDescription(
        'Sale del último servicio registrado: se cambia desde «Servicios».',
      ),
    )
    expect(campo).toHaveAttribute('readonly')
    // Sin servicios se puede escribir.
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Editar HK1111' }))
    const otro = within(
      screen.getByRole('dialog', { name: 'Editar aeronave HK1111' }),
    ).getByLabelText('Horas al último servicio (H:MM)')
    await waitFor(() => expect(otro).not.toHaveAttribute('readonly'))
  })

  describe('«Faltan para el próximo servicio»', () => {
    const ETIQUETA_FALTAN = 'Faltan para el próximo servicio (H:MM)'
    const ETIQUETA_BASE = 'Horas al último servicio (H:MM)'

    async function abrirHK5094() {
      renderizar('director')
      fireEvent.click(await screen.findByRole('button', { name: 'Editar HK5094' }))
      const dialogo = screen.getByRole('dialog', { name: 'Editar aeronave HK5094' })
      // HK5094: 1342:10 en total, servicio cada 100 h y 91:40 desde el servicio → faltan 8:20.
      await waitFor(() =>
        expect(within(dialogo).getByLabelText(ETIQUETA_FALTAN)).toHaveValue('8:20'),
      )
      return dialogo
    }

    it('sin servicios: cambiar «Horas al último servicio» actualiza «Faltan» y al revés', async () => {
      sembrarFlota()
      const dialogo = await abrirHK5094()
      const faltan = within(dialogo).getByLabelText(ETIQUETA_FALTAN)
      const base = within(dialogo).getByLabelText(ETIQUETA_BASE)
      await waitFor(() => expect(faltan).not.toHaveAttribute('readonly'))

      fireEvent.change(base, { target: { value: '1340:00' } })
      expect(faltan).toHaveValue('97:50')

      fireEvent.change(faltan, { target: { value: '70:00' } })
      // 1342:10 − (100:00 − 70:00) = 1312:10
      expect(base).toHaveValue('1312:10')

      fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
      expect(await screen.findByText('Aeronave actualizada.')).toBeInTheDocument()
      expect(controlSimulado.filas('aeronaves').find((a) => a.id === 'av-5094')).toMatchObject({
        servicio_base_min: 78730,
      })
      expect(controlSimulado.filas('servicios_mantenimiento')).toHaveLength(0)
    })

    it('si cambia el intervalo o las horas iniciales, «Faltan» se recalcula con la misma base', async () => {
      sembrarFlota()
      const dialogo = await abrirHK5094()
      const faltan = within(dialogo).getByLabelText(ETIQUETA_FALTAN)
      fireEvent.change(within(dialogo).getByLabelText('Servicio cada'), {
        target: { value: '3000' },
      })
      // Intervalo de 50 h con 91:40 desde el servicio: ya está vencido → no hay «faltan» que mostrar.
      expect(faltan).toHaveValue('')
      fireEvent.change(within(dialogo).getByLabelText('Servicio cada'), {
        target: { value: '6000' },
      })
      expect(faltan).toHaveValue('8:20')
      fireEvent.change(within(dialogo).getByLabelText('Horas iniciales (H:MM)'), {
        target: { value: '1260:30' },
      })
      // 10:00 más de horas totales con la misma base: faltan 10:00 menos.
      expect(faltan).toHaveValue('')
    })

    it('H-04: se escriben solo con números y al salir quedan en H:MM', async () => {
      sembrarFlota()
      const dialogo = await abrirHK5094()
      const faltan = within(dialogo).getByLabelText(ETIQUETA_FALTAN)
      const base = within(dialogo).getByLabelText(ETIQUETA_BASE)
      const iniciales = within(dialogo).getByLabelText('Horas iniciales (H:MM)')
      await waitFor(() => expect(faltan).not.toHaveAttribute('readonly'))
      for (const campo of [iniciales, base, faltan]) {
        expect(campo).toHaveAttribute('inputmode', 'decimal')
      }
      const escribirYSalir = (campo: HTMLElement, value: string) => {
        fireEvent.change(campo, { target: { value } })
        fireEvent.blur(campo)
      }

      escribirYSalir(iniciales, '126030')
      expect(iniciales).toHaveValue('1260:30')
      escribirYSalir(base, '134000')
      expect(base).toHaveValue('1340:00')
      escribirYSalir(faltan, '7000')
      expect(faltan).toHaveValue('70:00')
      // 1260:30 + 91:40 = 1352:10 en total; 1352:10 − (100:00 − 70:00) = 1322:10.
      expect(base).toHaveValue('1322:10')

      fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
      expect(await screen.findByText('Aeronave actualizada.')).toBeInTheDocument()
      expect(controlSimulado.filas('aeronaves').find((a) => a.id === 'av-5094')).toMatchObject({
        horas_iniciales_min: 75630,
        servicio_base_min: 79330,
      })
    })

    it('H-04: minutos de más de 59, mensaje claro', async () => {
      sembrarFlota()
      const dialogo = await abrirHK5094()
      const faltan = within(dialogo).getByLabelText(ETIQUETA_FALTAN)
      await waitFor(() => expect(faltan).not.toHaveAttribute('readonly'))
      fireEvent.change(faltan, { target: { value: '7075' } })
      fireEvent.blur(faltan)
      expect(faltan).toHaveValue('7075')
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
      expect(
        await within(dialogo).findByText('Los minutos van de 00 a 59 (H:MM).'),
      ).toBeInTheDocument()
    })

    it('valida el rango, el formato y que la base no quede negativa', async () => {
      sembrarFlota()
      const dialogo = await abrirHK5094()
      const faltan = within(dialogo).getByLabelText(ETIQUETA_FALTAN)
      const base = within(dialogo).getByLabelText(ETIQUETA_BASE)
      const guardar = () =>
        fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))

      fireEvent.change(faltan, { target: { value: '100:01' } })
      guardar()
      expect(
        await within(dialogo).findByText(
          'Debe estar entre 0:00 y 100:00 (el intervalo de servicio).',
        ),
      ).toBeInTheDocument()
      expect(base).toHaveValue('1250:30')

      fireEvent.change(faltan, { target: { value: 'abc' } })
      guardar()
      expect(
        await within(dialogo).findByText('Escribe las horas en formato H:MM (ej. 1250:30).'),
      ).toBeInTheDocument()
      expect(controlSimulado.filas('aeronaves').find((a) => a.id === 'av-5094')).toMatchObject({
        servicio_base_min: 75030,
      })
    })

    it('con servicios registrados, la base no se edita: un «Faltan» nuevo registra un servicio de ajuste', async () => {
      sembrarFlota()
      controlSimulado.sembrar('servicios_mantenimiento', [
        { id: 's-1', aeronave_id: 'av-5094', fecha: '2026-06-01', horas_aeronave_min: 75030 },
      ])
      const dialogo = await abrirHK5094()
      const faltan = within(dialogo).getByLabelText(ETIQUETA_FALTAN)
      await waitFor(() =>
        expect(within(dialogo).getByLabelText(ETIQUETA_BASE)).toHaveAttribute('readonly'),
      )
      expect(faltan).toHaveAccessibleDescription(/ajuste manual de hoy/)

      fireEvent.change(faltan, { target: { value: '70:00' } })
      // La base queda como está: la fija el servicio más reciente (trigger de la base).
      expect(within(dialogo).getByLabelText(ETIQUETA_BASE)).toHaveValue('1250:30')
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
      expect(await screen.findByText('Aeronave actualizada.')).toBeInTheDocument()
      const servicios = controlSimulado.filas('servicios_mantenimiento')
      expect(servicios).toHaveLength(2)
      expect(servicios.find((s) => s.id !== 's-1')).toMatchObject({
        aeronave_id: 'av-5094',
        fecha: fechaEnBogota(new Date()),
        horas_aeronave_min: 78730,
        tipo: 'ajuste',
        notas: 'Ajuste manual: faltaban 70:00 para el próximo servicio (servicio cada 100 h).',
      })
    })

    it('con servicios y «Faltan» sin cambios, no se registra ningún ajuste', async () => {
      sembrarFlota()
      controlSimulado.sembrar('servicios_mantenimiento', [
        { id: 's-1', aeronave_id: 'av-5094', fecha: '2026-06-01', horas_aeronave_min: 75030 },
      ])
      const dialogo = await abrirHK5094()
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
      expect(await screen.findByText('Aeronave actualizada.')).toBeInTheDocument()
      expect(controlSimulado.filas('servicios_mantenimiento')).toHaveLength(1)
    })

    it('si el ajuste no se puede registrar, avisa que la aeronave sí se guardó', async () => {
      sembrarFlota()
      controlSimulado.sembrar('servicios_mantenimiento', [
        { id: 's-1', aeronave_id: 'av-5094', fecha: '2026-06-01', horas_aeronave_min: 75030 },
      ])
      const dialogo = await abrirHK5094()
      await waitFor(() =>
        expect(within(dialogo).getByLabelText(ETIQUETA_BASE)).toHaveAttribute('readonly'),
      )
      controlSimulado.fallar('servicios_mantenimiento', 'insert', errorPostgrest('42501'))
      fireEvent.change(within(dialogo).getByLabelText(ETIQUETA_FALTAN), {
        target: { value: '70:00' },
      })
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
      expect(
        await screen.findByText(
          /Se guardó la aeronave, pero no se pudo registrar el ajuste de servicio/,
        ),
      ).toBeInTheDocument()
    })
  })

  it('desmarcar «Activa» la deja como inactiva', async () => {
    sembrarFlota()
    renderizar('director')
    fireEvent.click(await screen.findByRole('button', { name: 'Editar HK1111' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar aeronave HK1111' })
    fireEvent.click(within(dialogo).getByLabelText('Activa'))
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(fila('HK1111')).toHaveTextContent('Inactiva'))
  })

  it('el error del servidor se muestra dentro del diálogo', async () => {
    sembrarFlota()
    controlSimulado.fallar('aeronaves', 'insert', errorPostgrest('23505'))
    renderizar('admin')
    fireEvent.click(await screen.findByRole('button', { name: '+ Nueva aeronave' }))
    const dialogo = screen.getByRole('dialog', { name: 'Nueva aeronave' })
    fireEvent.change(within(dialogo).getByLabelText('Matrícula'), { target: { value: 'HK5094' } })
    fireEvent.change(within(dialogo).getByLabelText('Servicio cada'), {
      target: { value: '3000' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'Ya existe una aeronave con la matrícula HK5094.',
    )
  })

  it('admin elimina con confirmación', async () => {
    sembrarFlota()
    renderizar('admin')
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar HK2222' }))
    const confirmacion = screen.getByRole('dialog', { name: 'Eliminar aeronave' })
    expect(confirmacion).toHaveTextContent('¿Eliminar la aeronave HK2222?')
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Eliminar' }))
    expect(await screen.findByText('Se eliminó la aeronave HK2222.')).toBeInTheDocument()
    expect(controlSimulado.filas('aeronaves').map((a) => a.matricula)).toEqual(['HK5094', 'HK1111'])
  })

  it('si tiene vuelos, no se elimina y lo explica', async () => {
    sembrarFlota()
    controlSimulado.fallar('aeronaves', 'delete', errorPostgrest('23503'))
    renderizar('admin')
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar HK5094' }))
    const confirmacion = screen.getByRole('dialog', { name: 'Eliminar aeronave' })
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Eliminar' }))
    expect(
      await screen.findByText(
        'No se puede eliminar: la aeronave tiene vuelos registrados. Desmarca «Activa» para dejar de usarla.',
      ),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('aeronaves')).toHaveLength(3)
  })
})

describe('formato de la flota', () => {
  it('duraciones negativas con signo menos (datos inconsistentes)', () => {
    expect(duracionParaMostrar(-90)).toBe('−1:30')
    expect(duracionParaMostrar(90)).toBe('1:30')
  })

  it('texto del estado', () => {
    const base = { totalMin: 0, desdeServicioMin: 0, porcentaje: 0 }
    expect(textoEstado({ ...base, restanteMin: 600, estado: 'verde' })).toBe(
      'Al día · faltan 10:00',
    )
    expect(textoEstado({ ...base, restanteMin: 20, estado: 'ambar' })).toBe(
      'Servicio próximo · faltan 0:20',
    )
    expect(textoEstado({ ...base, restanteMin: -75, estado: 'rojo' })).toBe('Vencido por 1:15')
  })
})

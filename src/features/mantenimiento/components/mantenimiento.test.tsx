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
import { escribirTiempo, partesDelCampo, valorDelTiempo } from '@/test/tiempo'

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
      '!Servicio próximo · faltan 08:20',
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
  it('admin crea una aeronave: valida HH:MM y que el servicio no supere las horas totales', async () => {
    renderizar('admin')
    fireEvent.click(await screen.findByRole('button', { name: '+ Nueva aeronave' }))
    const dialogo = screen.getByRole('dialog', { name: 'Nueva aeronave' })

    escribirTiempo('Horas iniciales (HH:MM)', '12:75', dialogo)
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(await within(dialogo).findByText('Escribe la matrícula.')).toBeInTheDocument()
    expect(
      within(dialogo).getByText('Elige cada cuántas horas es el servicio.'),
    ).toBeInTheDocument()
    expect(within(dialogo).getByText('Los minutos van de 00 a 59')).toBeInTheDocument()

    fireEvent.change(within(dialogo).getByLabelText('Matrícula'), { target: { value: 'hk-900' } })
    fireEvent.change(within(dialogo).getByLabelText('Modelo'), { target: { value: 'B200' } })
    fireEvent.change(within(dialogo).getByLabelText('Servicio cada'), {
      target: { value: '6000' },
    })
    escribirTiempo('Horas iniciales (HH:MM)', '1250:30', dialogo)
    escribirTiempo('Horas al último servicio (HH:MM)', '130000', dialogo)
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(
      await within(dialogo).findByText(
        'No pueden ser más que las horas totales de la aeronave (1250:30).',
      ),
    ).toBeInTheDocument()

    escribirTiempo('Horas al último servicio (HH:MM)', '1200:00', dialogo)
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

  it('datos de la bitácora: marca, clase, tipo, motor y H.P. (los H.P. son un entero)', async () => {
    sembrarFlota()
    renderizar('director')
    fireEvent.click(await screen.findByRole('button', { name: 'Editar HK5094' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar aeronave HK5094' })
    fireEvent.change(within(dialogo).getByLabelText('Marca'), { target: { value: ' Beechcraft ' } })
    fireEvent.change(within(dialogo).getByLabelText('Clase'), { target: { value: 'Bimo' } })
    fireEvent.change(within(dialogo).getByLabelText('Tipo'), { target: { value: 'BE20' } })
    fireEvent.change(within(dialogo).getByLabelText('Marca del motor'), {
      target: { value: 'Pratt & Whitney' },
    })
    fireEvent.change(within(dialogo).getByLabelText('H.P.'), { target: { value: '850.5' } })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(
      await within(dialogo).findByText('Escribe los H.P. como un número entero, por ejemplo 350.'),
    ).toBeInTheDocument()

    fireEvent.change(within(dialogo).getByLabelText('H.P.'), { target: { value: '850' } })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(controlSimulado.filas('aeronaves').find((a) => a.id === 'av-5094')).toMatchObject({
      marca: 'Beechcraft',
      clase: 'Bimo',
      tipo: 'BE20',
      marca_motor: 'Pratt & Whitney',
      hp: 850,
    })

    // Al volver a abrir, el formulario trae lo guardado; vaciar los deja en null.
    fireEvent.click(screen.getByRole('button', { name: 'Editar HK5094' }))
    const otraVez = screen.getByRole('dialog', { name: 'Editar aeronave HK5094' })
    expect(within(otraVez).getByLabelText('Clase')).toHaveValue('Bimo')
    expect(within(otraVez).getByLabelText('H.P.')).toHaveValue('850')
    fireEvent.change(within(otraVez).getByLabelText('Clase'), { target: { value: '' } })
    fireEvent.change(within(otraVez).getByLabelText('H.P.'), { target: { value: '' } })
    fireEvent.change(within(otraVez).getByLabelText('Marca'), { target: { value: '' } })
    fireEvent.click(within(otraVez).getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(controlSimulado.filas('aeronaves').find((a) => a.id === 'av-5094')).toMatchObject({
      marca: null,
      clase: null,
      hp: null,
      tipo: 'BE20',
    })
  })

  it('director edita las horas: el formulario trae los valores en HH:MM y la tabla se actualiza', async () => {
    sembrarFlota()
    renderizar('director')
    fireEvent.click(await screen.findByRole('button', { name: 'Editar HK5094' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar aeronave HK5094' })
    expect(valorDelTiempo('Horas iniciales (HH:MM)', dialogo)).toBe('1250:30')
    expect(within(dialogo).getByLabelText('Servicio cada')).toHaveValue('6000')
    await waitFor(() =>
      expect(
        partesDelCampo('Horas al último servicio (HH:MM)', dialogo).horas,
      ).toHaveAccessibleDescription(expect.stringContaining('Horas totales actuales: 1342:10')),
    )

    escribirTiempo('Horas al último servicio (HH:MM)', '1340:00', dialogo)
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
    const campo = partesDelCampo('Horas al último servicio (HH:MM)', dialogo).horas
    await waitFor(() =>
      expect(campo).toHaveAccessibleDescription(
        expect.stringContaining(
          'Sale del último servicio registrado: se cambia desde «Servicios».',
        ),
      ),
    )
    expect(campo).toHaveAttribute('readonly')
    // Sin servicios se puede escribir.
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Editar HK1111' }))
    const otro = partesDelCampo(
      'Horas al último servicio (HH:MM)',
      screen.getByRole('dialog', { name: 'Editar aeronave HK1111' }),
    ).horas
    await waitFor(() => expect(otro).not.toHaveAttribute('readonly'))
  })

  describe('«Faltan para el próximo servicio»', () => {
    const ETIQUETA_FALTAN = 'Faltan para el próximo servicio (HH:MM)'
    const ETIQUETA_BASE = 'Horas al último servicio (HH:MM)'

    async function abrirHK5094() {
      renderizar('director')
      fireEvent.click(await screen.findByRole('button', { name: 'Editar HK5094' }))
      const dialogo = screen.getByRole('dialog', { name: 'Editar aeronave HK5094' })
      // HK5094: 1342:10 en total, servicio cada 100 h y 91:40 desde el servicio → faltan 08:20.
      await waitFor(() => expect(valorDelTiempo(ETIQUETA_FALTAN, dialogo)).toBe('08:20'))
      return dialogo
    }

    it('sin servicios: cambiar «Horas al último servicio» actualiza «Faltan» y al revés', async () => {
      sembrarFlota()
      const dialogo = await abrirHK5094()
      const { horas } = partesDelCampo(ETIQUETA_FALTAN, dialogo)
      await waitFor(() => expect(horas).not.toHaveAttribute('readonly'))

      escribirTiempo(ETIQUETA_BASE, '1340:00', dialogo)
      expect(valorDelTiempo(ETIQUETA_FALTAN, dialogo)).toBe('97:50')

      escribirTiempo(ETIQUETA_FALTAN, '70:00', dialogo)
      // 1342:10 − (100:00 − 70:00) = 1312:10
      expect(valorDelTiempo(ETIQUETA_BASE, dialogo)).toBe('1312:10')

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
      fireEvent.change(within(dialogo).getByLabelText('Servicio cada'), {
        target: { value: '3000' },
      })
      // Intervalo de 50 h con 91:40 desde el servicio: ya está vencido → no hay «faltan» que mostrar.
      expect(valorDelTiempo(ETIQUETA_FALTAN, dialogo)).toBe('')
      fireEvent.change(within(dialogo).getByLabelText('Servicio cada'), {
        target: { value: '6000' },
      })
      expect(valorDelTiempo(ETIQUETA_FALTAN, dialogo)).toBe('08:20')
      escribirTiempo('Horas iniciales (HH:MM)', '1260:30', dialogo)
      // 10:00 más de horas totales con la misma base: faltan 10:00 menos.
      expect(valorDelTiempo(ETIQUETA_FALTAN, dialogo)).toBe('')
    })

    it('H-04: las tres duraciones tienen dos partes numéricas y se calculan entre sí', async () => {
      sembrarFlota()
      const dialogo = await abrirHK5094()
      const INICIALES = 'Horas iniciales (HH:MM)'
      const { horas } = partesDelCampo(ETIQUETA_FALTAN, dialogo)
      await waitFor(() => expect(horas).not.toHaveAttribute('readonly'))
      for (const etiqueta of [INICIALES, ETIQUETA_BASE, ETIQUETA_FALTAN]) {
        expect(partesDelCampo(etiqueta, dialogo).horas).toHaveAttribute('inputmode', 'numeric')
      }

      escribirTiempo(INICIALES, '126030', dialogo)
      expect(valorDelTiempo(INICIALES, dialogo)).toBe('1260:30')
      escribirTiempo(ETIQUETA_BASE, '134000', dialogo)
      expect(valorDelTiempo(ETIQUETA_BASE, dialogo)).toBe('1340:00')
      escribirTiempo(ETIQUETA_FALTAN, '7000', dialogo)
      expect(valorDelTiempo(ETIQUETA_FALTAN, dialogo)).toBe('70:00')
      // 1260:30 + 91:40 = 1352:10 en total; 1352:10 − (100:00 − 70:00) = 1322:10.
      expect(valorDelTiempo(ETIQUETA_BASE, dialogo)).toBe('1322:10')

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
      const { horas } = partesDelCampo(ETIQUETA_FALTAN, dialogo)
      await waitFor(() => expect(horas).not.toHaveAttribute('readonly'))
      escribirTiempo(ETIQUETA_FALTAN, '7075', dialogo)
      expect(valorDelTiempo(ETIQUETA_FALTAN, dialogo)).toBe('70:75')
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
      expect(await within(dialogo).findByText('Los minutos van de 00 a 59')).toBeInTheDocument()
    })

    it('valida el rango, los minutos y que la base no quede negativa', async () => {
      sembrarFlota()
      const dialogo = await abrirHK5094()
      const faltan = partesDelCampo(ETIQUETA_FALTAN, dialogo).horas
      await waitFor(() => expect(faltan).not.toHaveAttribute('readonly'))
      const guardar = () =>
        fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))

      escribirTiempo(ETIQUETA_FALTAN, '100:01', dialogo)
      guardar()
      expect(
        await within(dialogo).findByText(
          'Debe estar entre 00:00 y 100:00 (el intervalo de servicio).',
        ),
      ).toBeInTheDocument()
      expect(valorDelTiempo(ETIQUETA_BASE, dialogo)).toBe('1250:30')

      escribirTiempo(ETIQUETA_FALTAN, '10:75', dialogo)
      guardar()
      expect(await within(dialogo).findByText('Los minutos van de 00 a 59')).toBeInTheDocument()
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
      const faltan = partesDelCampo(ETIQUETA_FALTAN, dialogo).horas
      await waitFor(() =>
        expect(partesDelCampo(ETIQUETA_BASE, dialogo).horas).toHaveAttribute('readonly'),
      )
      expect(faltan).toHaveAccessibleDescription(/ajuste manual de hoy/)

      escribirTiempo(ETIQUETA_FALTAN, '70:00', dialogo)
      // La base queda como está: la fija el servicio más reciente (trigger de la base).
      expect(valorDelTiempo(ETIQUETA_BASE, dialogo)).toBe('1250:30')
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
        expect(partesDelCampo(ETIQUETA_BASE, dialogo).horas).toHaveAttribute('readonly'),
      )
      controlSimulado.fallar('servicios_mantenimiento', 'insert', errorPostgrest('42501'))
      escribirTiempo(ETIQUETA_FALTAN, '70:00', dialogo)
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
    expect(duracionParaMostrar(-90)).toBe('−01:30')
    expect(duracionParaMostrar(90)).toBe('01:30')
  })

  it('texto del estado', () => {
    const base = { totalMin: 0, desdeServicioMin: 0, porcentaje: 0 }
    expect(textoEstado({ ...base, restanteMin: 600, estado: 'verde' })).toBe(
      'Al día · faltan 10:00',
    )
    expect(textoEstado({ ...base, restanteMin: 20, estado: 'ambar' })).toBe(
      'Servicio próximo · faltan 00:20',
    )
    expect(textoEstado({ ...base, restanteMin: -75, estado: 'rojo' })).toBe('Vencido por 01:15')
  })
})

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fechaEnBogota } from '@/domain/tiempos'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import {
  controlSimulado,
  errorPostgrest,
  supabaseSimulado,
  type RolPrueba,
} from '@/test/supabaseSimulado'
import { BUCKET_VUELOS } from '../types'
import { VueloPage } from './VueloPage'
import { escribirTiempo, partesDelCampo, valorDelTiempo } from '@/test/tiempo'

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
    { id: 'ap-skcl', codigo_oaci: 'SKCL', descripcion: 'Alfonso Bonilla, Cali', activo: false },
  ])
}

function renderizar(rol: RolPrueba = 'director', perfil = {}) {
  sembrar()
  controlSimulado.conSesion(rol, perfil)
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

const escribir = (etiqueta: string, valor: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })

function elegirAeropuerto(campo: 'Origen' | 'Destino', codigo: string) {
  escribir(campo, codigo)
}

/** Llena un vuelo válido que cruza la medianoche (total 01:30, vuelo 01:20). */
async function llenarVuelo() {
  await screen.findByLabelText('Aeronave')
  escribir('Aeronave', 'av-900')
  escribir('Tipo de vuelo', 'ferry')
  elegirAeropuerto('Origen', 'SKAR')
  elegirAeropuerto('Destino', 'SKBO')
  escribir('Piloto', 't-ana')
  escribir('Copiloto', 't-beto')
  escribirTiempo('Hora encendido', '2330')
  escribirTiempo('Hora apagado', '0100')
  escribirTiempo('Hora despegue', '2335')
  escribirTiempo('Hora aterrizaje', '0055')
}

const guardar = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar reporte' }))

beforeEach(() => controlSimulado.reiniciar())

describe('Registrar vuelo: pantalla', () => {
  it('ofrece solo aeronaves activas, sugiere aeropuertos activos y deja Observaciones al final', async () => {
    renderizar()
    const aeronave = await screen.findByLabelText('Aeronave')
    const matriculas = within(aeronave)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(matriculas).toEqual(['(Elige)', 'HK900', 'HK901'])
    expect(screen.getByLabelText('Fecha')).toHaveValue(hoy)

    // Origen y Destino son casillas de texto con sugerencias (datalist) de los aeropuertos activos.
    const origen = screen.getByLabelText('Origen')
    expect(origen.tagName).toBe('INPUT')
    const sugerencias = Array.from(
      document.querySelectorAll(`datalist[id="${origen.getAttribute('list')}"] option`),
    ).map((o) => (o as HTMLOptionElement).value)
    expect(sugerencias).toContain('SKAR')
    expect(sugerencias).not.toContain('SKCL')
    fireEvent.change(origen, { target: { value: 'skcl' } })
    expect(origen).toHaveValue('SKCL')

    const obs = screen.getByPlaceholderText('Escriba aquí cualquier información relevante al vuelo')
    const botones = screen.getAllByRole('textbox')
    expect(botones[botones.length - 1]).toBe(obs)
  })

  it('guardar vacío muestra los mensajes junto a cada campo y no guarda', async () => {
    renderizar()
    await screen.findByLabelText('Aeronave')
    guardar()
    expect(await screen.findByText('Elige la aeronave.')).toBeInTheDocument()
    expect(screen.getByText('Elige el tipo de vuelo.')).toBeInTheDocument()
    expect(screen.getByText('Elige el piloto.')).toBeInTheDocument()
    expect(screen.getAllByText(/Escribe la hora como HH:MM/)).toHaveLength(4)
    expect(controlSimulado.filas('vuelos')).toHaveLength(0)
  })

  it('calcula en vivo el tiempo total y de vuelo cruzando la medianoche', async () => {
    renderizar()
    await screen.findByLabelText('Aeronave')
    escribirTiempo('Hora encendido', '2330')
    escribirTiempo('Hora apagado', '0100')
    expect(valorDelTiempo('Hora encendido')).toBe('23:30')
    escribirTiempo('Hora despegue', '2335')
    escribirTiempo('Hora aterrizaje', '0055')
    expect(screen.getByTestId('calculo-tiempos')).toHaveTextContent('Tiempo total: 01:30')
    expect(screen.getByTestId('calculo-tiempos')).toHaveTextContent('Tiempo de vuelo: 01:20')
  })

  it('combustible: consumido en vivo en lb y gal (AVGAS 6 lb/gal)', async () => {
    renderizar()
    await screen.findByLabelText('Aeronave')
    expect(screen.getByTestId('calculo-combustible')).toHaveTextContent('—')
    escribir('Tipo de combustible', 'avgas')
    escribir('Total en aeronave', '100')
    escribir('Remanente', '40')
    expect(screen.getByTestId('calculo-combustible')).toHaveTextContent('60 lb · 10 gal')
    escribir('Unidad total', 'gal')
    // 100 gal = 600 lb; 40 lb de remanente → 560 lb consumidos.
    expect(screen.getByTestId('calculo-combustible')).toHaveTextContent('560 lb · 93,3 gal')
  })

  it('valida visual + instrumentos, tiempo de vuelo y combustible al guardar', async () => {
    renderizar()
    await llenarVuelo()
    escribirTiempo('Tiempo visual (HH:MM)', '01:00')
    escribirTiempo('Tiempo instrumentos (HH:MM)', '00:45')
    escribir('Tipo de combustible', 'jet_a1')
    escribir('Total en aeronave', '100')
    escribir('Remanente', '120')
    guardar()
    expect(await screen.findByText(/Visual \+ instrumentos \(01:45\)/)).toBeInTheDocument()
    expect(
      screen.getByText('El remanente no puede superar el total en la aeronave.'),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')).toHaveLength(0)
  })

  it('H-04: «0200» en visual e instrumentos se ve como 02:00 y se guarda en minutos', async () => {
    renderizar()
    await llenarVuelo()
    escribirTiempo('Hora encendido', '0800')
    escribirTiempo('Hora apagado', '1300')
    escribirTiempo('Hora despegue', '0810')
    escribirTiempo('Hora aterrizaje', '1250')
    for (const etiqueta of ['Tiempo visual (HH:MM)', 'Tiempo instrumentos (HH:MM)']) {
      expect(partesDelCampo(etiqueta).horas).toHaveAttribute('inputmode', 'numeric')
      escribirTiempo(etiqueta, '0200')
      expect(valorDelTiempo(etiqueta)).toBe('02:00')
    }
    guardar()
    await waitFor(() => expect(controlSimulado.filas('vuelos')).toHaveLength(1))
    expect(controlSimulado.filas('vuelos')[0]).toMatchObject({
      hora_encendido: '08:00',
      tiempo_visual_min: 120,
      tiempo_instrumentos_min: 120,
    })
  })

  it('el tipo "Otro" pide que se especifique', async () => {
    renderizar()
    await llenarVuelo()
    escribir('Tipo de vuelo', 'otro')
    guardar()
    expect(await screen.findByText('Escribe cuál es el tipo de vuelo.')).toBeInTheDocument()
  })

  it('piloto ≠ copiloto', async () => {
    renderizar()
    await llenarVuelo()
    // El copiloto no se ofrece igual al piloto: elegir al piloto como copiloto no es posible.
    const copiloto = screen.getByLabelText('Copiloto')
    expect(within(copiloto).queryByRole('option', { name: 'Ana Rojas' })).not.toBeInTheDocument()
    expect(
      within(copiloto).queryByRole('option', { name: 'Inés Inactiva' }),
    ).not.toBeInTheDocument()
  })
})

describe('Registrar vuelo: guardado', () => {
  it('guarda el vuelo, avisa, limpia el formulario y refresca mantenimiento', async () => {
    renderizar()
    await llenarVuelo()
    escribir('Operador', 'Oscar Operador')
    escribir('Hoja N°', '123')
    fireEvent.change(screen.getByPlaceholderText(/información relevante/), {
      target: { value: 'Sin novedad' },
    })
    guardar()
    expect(await screen.findByText('Vuelo registrado correctamente.')).toBeInTheDocument()
    const [fila] = controlSimulado.filas('vuelos')
    expect(fila).toMatchObject({
      fecha: hoy,
      aeronave_id: 'av-900',
      piloto_id: 't-ana',
      copiloto_id: 't-beto',
      operador: 'Oscar Operador',
      origen: 'SKAR',
      destino: 'SKBO',
      hora_encendido: '23:30',
      hora_apagado: '01:00',
      tiempo_total_min: 90,
      tiempo_vuelo_min: 80,
      tipo_vuelo: 'ferry',
      numero_hoja: '123',
      observaciones: 'Sin novedad',
      combustible_tipo: null,
    })
    await waitFor(() => expect(valorDelTiempo('Hora encendido')).toBe(''))
    expect(screen.getByLabelText('Piloto')).toHaveValue('')
  })

  it('asegura el origen y el destino escritos (aunque no existan) antes de guardar el vuelo', async () => {
    renderizar('piloto')
    await llenarVuelo()
    escribir('Origen', 'skzz')
    escribir('Destino', 'SKZZ')
    vi.mocked(supabaseSimulado.rpc).mockClear()
    guardar()
    await screen.findByText('Vuelo registrado correctamente.')
    const llamadas = vi
      .mocked(supabaseSimulado.rpc)
      .mock.calls.filter(([nombre]) => nombre === 'asegurar_aeropuerto')
    // Mismo código en origen y destino: se asegura una sola vez.
    expect(llamadas).toEqual([['asegurar_aeropuerto', { p_codigo: 'SKZZ' }]])
    expect(controlSimulado.filas('vuelos')[0]).toMatchObject({ origen: 'SKZZ', destino: 'SKZZ' })
  })

  it('si no se puede asegurar el aeropuerto, no se guarda el vuelo y se explica', async () => {
    renderizar()
    await llenarVuelo()
    controlSimulado.fallarFuncion('asegurar_aeropuerto', errorPostgrest('42501'))
    guardar()
    expect(
      await screen.findByText(/No tienes permiso para registrar este vuelo/),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')).toHaveLength(0)
  })

  it('guarda combustible en galones', async () => {
    renderizar()
    await llenarVuelo()
    escribir('Tipo de combustible', 'jet_a1')
    escribir('Total en aeronave', '50')
    escribir('Unidad total', 'gal')
    escribir('Remanente', '20')
    escribir('Unidad remanente', 'gal')
    guardar()
    await screen.findByText('Vuelo registrado correctamente.')
    expect(controlSimulado.filas('vuelos')[0]).toMatchObject({
      combustible_tipo: 'jet_a1',
      combustible_total: 50,
      combustible_total_unidad: 'gal',
      combustible_remanente: 20,
      combustible_remanente_unidad: 'gal',
      combustible_tanqueado: null,
    })
  })

  it('sube los documentos al bucket y crea las filas de adjuntos', async () => {
    renderizar()
    await llenarVuelo()
    const pdf = new File(['x'], 'hoja de vuelo.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Documentos del vuelo'), { target: { files: [pdf] } })
    expect(screen.getByRole('list', { name: 'Archivos para adjuntar' })).toHaveTextContent(
      'hoja de vuelo.pdf',
    )
    guardar()
    await screen.findByText('Vuelo registrado correctamente.')
    const [vuelo] = controlSimulado.filas('vuelos')
    const [adjunto] = controlSimulado.filas('adjuntos')
    expect(adjunto).toMatchObject({
      bucket: BUCKET_VUELOS,
      vuelo_id: vuelo.id,
      nombre_archivo: 'hoja de vuelo.pdf',
      tipo_mime: 'application/pdf',
    })
    expect(controlSimulado.archivos(BUCKET_VUELOS)).toEqual([adjunto.ruta])
    expect(String(adjunto.ruta).startsWith(`${vuelo.id}/`)).toBe(true)
  })

  it('rechaza al elegir un archivo de tipo no permitido o de más de 10 MB', async () => {
    renderizar()
    await screen.findByLabelText('Documentos del vuelo')
    const exe = new File(['x'], 'virus.exe', { type: 'application/x-msdownload' })
    const grande = new File(['x'], 'grande.png', { type: 'image/png' })
    Object.defineProperty(grande, 'size', { value: 11 * 1024 * 1024 })
    fireEvent.change(screen.getByLabelText('Documentos del vuelo'), {
      target: { files: [exe, grande] },
    })
    expect(
      screen.getByText(/virus\.exe: Solo se aceptan archivos PDF, JPG o PNG\./),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/grande\.png: El archivo supera el límite de 10 MB\./),
    ).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Archivos para adjuntar' })).not.toBeInTheDocument()
  })

  it('si un documento falla, el vuelo queda guardado y se avisa cuál no se adjuntó', async () => {
    renderizar()
    await llenarVuelo()
    controlSimulado.fallarStorage(BUCKET_VUELOS, 'upload', {
      name: 'StorageApiError',
      message: 'falla',
      status: 500,
      statusCode: '500',
    })
    const pdf = new File(['x'], 'a.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Documentos del vuelo'), { target: { files: [pdf] } })
    guardar()
    expect(
      await screen.findByText(/El vuelo quedó guardado, pero no se adjuntaron: a\.pdf/),
    ).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')).toHaveLength(1)
    expect(controlSimulado.filas('adjuntos')).toHaveLength(0)
  })

  it('un error de la base se muestra y no limpia el formulario', async () => {
    renderizar()
    await llenarVuelo()
    controlSimulado.fallar('vuelos', 'insert', errorPostgrest('42501'))
    guardar()
    expect(
      await screen.findByText(/No tienes permiso para registrar este vuelo/),
    ).toBeInTheDocument()
    expect(valorDelTiempo('Hora encendido')).toBe('23:30')
  })
})

describe('Registrar vuelo: avisos antes de guardar', () => {
  it('programación LIBRE: confirma o cancela con el diálogo', async () => {
    renderizar()
    controlSimulado.definirFuncion('estado_programado_del_dia', () => [
      { tripulante_id: 't-ana', estado: 'libre' },
      { tripulante_id: 't-beto', estado: 'vacaciones' },
    ])
    await llenarVuelo()
    guardar()
    const dialogo = await screen.findByRole('dialog', { name: 'Revisa antes de guardar' })
    expect(dialogo).toHaveTextContent('Ana Rojas estaba programado en LIBRE ese día.')
    expect(dialogo).toHaveTextContent('Beto Díaz estaba programado en VACACIONES ese día.')
    expect(controlSimulado.filas('vuelos')).toHaveLength(0)

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')).toHaveLength(0)

    guardar()
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Guardar de todos modos',
      }),
    )
    await screen.findByText('Vuelo registrado correctamente.')
    expect(controlSimulado.filas('vuelos')).toHaveLength(1)
  })

  it('límite del día: 8 h previas + este vuelo de 01:30 supera las 9 h', async () => {
    renderizar()
    controlSimulado.definirFuncion('horas_para_limites', () => [
      { tripulante_id: 't-ana', fecha: hoy, minutos: 480, origen: 'vuelo' },
    ])
    await llenarVuelo()
    guardar()
    const dialogo = await screen.findByRole('dialog')
    expect(dialogo).toHaveTextContent(
      'Ana Rojas superaría el límite del día: 09:30 de 09:00 h (105 %).',
    )
    expect(dialogo).not.toHaveTextContent('Beto Díaz')
  })

  it('nota ámbar dentro del formulario desde el 50 %, sin diálogo, y no impide guardar', async () => {
    renderizar()
    controlSimulado.definirFuncion('horas_para_limites', () => [
      { tripulante_id: 't-ana', fecha: hoy, minutos: 240, origen: 'vuelo' },
    ])
    await llenarVuelo()
    // 04:00 previas + 01:30 de este vuelo = 05:30 de 09:00 h (61 %).
    const nota = await screen.findByRole('status', { name: 'Nota sobre límites de horas' })
    expect(nota).toHaveTextContent(
      'Ana Rojas llegaría al 61 % del límite del día (05:30 de 09:00 h).',
    )
    expect(nota).not.toHaveTextContent('Beto Díaz')
    guardar()
    await screen.findByText('Vuelo registrado correctamente.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('sin horas previas no hay nota ámbar', async () => {
    renderizar()
    await llenarVuelo()
    await waitFor(() => expect(screen.getByTestId('calculo-tiempos')).toHaveTextContent('01:30'))
    expect(
      screen.queryByRole('status', { name: 'Nota sobre límites de horas' }),
    ).not.toBeInTheDocument()
  })

  it('sin avisos guarda directo, sin diálogo', async () => {
    renderizar()
    await llenarVuelo()
    guardar()
    await screen.findByText('Vuelo registrado correctamente.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('si una revisión falla, lo dice en el diálogo y deja guardar', async () => {
    renderizar()
    await llenarVuelo()
    // Después de llenar: la consulta en vivo de la nota ámbar ya se hizo; falla la del guardado.
    controlSimulado.fallarFuncion('horas_para_limites', errorPostgrest('42501'))
    guardar()
    const dialogo = await screen.findByRole('dialog')
    expect(dialogo).toHaveTextContent('No se pudo revisar los límites de horas')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar de todos modos' }))
    await screen.findByText('Vuelo registrado correctamente.')
  })
})

describe('Registrar vuelo: según el rol', () => {
  it('el piloto queda fijo como piloto del vuelo y elige copiloto', async () => {
    renderizar('piloto')
    const piloto = await screen.findByLabelText('Piloto')
    expect(piloto).toBeDisabled()
    expect(piloto).toHaveValue('t-piloto')
    await screen.findByLabelText('Aeronave')
    escribir('Aeronave', 'av-900')
    escribir('Tipo de vuelo', 'survey')
    elegirAeropuerto('Origen', 'SKAR')
    elegirAeropuerto('Destino', 'SKBO')
    escribirTiempo('Hora encendido', '0800')
    escribirTiempo('Hora apagado', '0900')
    escribirTiempo('Hora despegue', '0805')
    escribirTiempo('Hora aterrizaje', '0855')
    guardar()
    await screen.findByText('Vuelo registrado correctamente.')
    expect(controlSimulado.filas('vuelos')[0]).toMatchObject({ piloto_id: 't-piloto' })
  })

  it('un piloto con cargo copiloto queda fijo como copiloto y elige piloto', async () => {
    renderizar('piloto', { tripulante_id: 't-beto' })
    const copiloto = await screen.findByLabelText('Copiloto')
    expect(copiloto).toBeDisabled()
    expect(copiloto).toHaveValue('t-beto')
    expect(screen.getByLabelText('Piloto')).not.toBeDisabled()
  })

  it('un piloto sin tripulante vinculado no puede registrar', async () => {
    renderizar('piloto', { tripulante_id: null })
    expect(await screen.findByText(/no está vinculado a un tripulante/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Guardar reporte' })).not.toBeInTheDocument()
  })

  it('el director y el admin eligen piloto y copiloto libremente', async () => {
    renderizar('admin')
    expect(await screen.findByLabelText('Piloto')).not.toBeDisabled()
    expect(screen.getByLabelText('Copiloto')).not.toBeDisabled()
  })
})

describe('Registrar vuelo: carga', () => {
  it('si falla una lista, muestra el error con Reintentar', async () => {
    sembrar()
    controlSimulado.conSesion('director')
    controlSimulado.fallar('aeropuertos', 'select', errorPostgrest('42501'))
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
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })
})

describe('Registrar vuelo: referencia horaria (COL o UTC)', () => {
  const referencia = () => screen.getByLabelText('Horas reportadas en')
  // La marca va a la derecha de la casilla y forma parte de la descripción de la hora.
  const marcaDe = (etiqueta: string) =>
    screen.getByRole('group', { name: etiqueta }).parentElement as HTMLElement
  const HORAS = ['Hora encendido', 'Hora apagado', 'Hora despegue', 'Hora aterrizaje']

  it('por defecto COL, con «COL» junto a cada hora; un aeropuerto fuera de Colombia sugiere UTC', async () => {
    renderizar()
    await llenarVuelo()
    expect(referencia()).toHaveValue('COL')
    expect(
      within(referencia())
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Hora local Colombia (COL)', 'UTC (Z)'])
    for (const h of HORAS) expect(marcaDe(h)).toHaveTextContent('COL')
    expect(screen.getByLabelText('Hora encendido, horas')).toHaveAccessibleDescription(/COL/)

    elegirAeropuerto('Destino', 'KMIA')
    expect(referencia()).toHaveValue('UTC')
    for (const h of HORAS) expect(marcaDe(h)).toHaveTextContent('UTC')
    elegirAeropuerto('Origen', 'SKBO')
    expect(referencia()).toHaveValue('UTC')
    // Si se corrige a un destino nacional, vuelve a COL (no se había elegido a mano).
    elegirAeropuerto('Destino', 'SKAR')
    expect(referencia()).toHaveValue('COL')
    elegirAeropuerto('Origen', 'MPTO')

    guardar()
    expect(await screen.findByText('Vuelo registrado correctamente.')).toBeInTheDocument()
    const [fila] = controlSimulado.filas('vuelos')
    // Las horas se guardan tal como se escribieron, con su referencia.
    expect(fila).toMatchObject({
      origen: 'MPTO',
      hora_encendido: '23:30',
      hora_aterrizaje: '00:55',
      referencia_horaria: 'UTC',
      tiempo_total_min: 90,
    })
    // El formulario limpio vuelve a COL.
    await waitFor(() => expect(referencia()).toHaveValue('COL'))
  })

  it('lo elegido a mano se respeta; si no coincide con la ruta, se explica', async () => {
    renderizar()
    await llenarVuelo()
    elegirAeropuerto('Destino', 'KMIA')
    expect(referencia()).toHaveValue('UTC')
    fireEvent.change(referencia(), { target: { value: 'COL' } })
    elegirAeropuerto('Origen', 'MPTO')
    expect(referencia()).toHaveValue('COL')
    expect(
      screen.getByText(
        'El origen o el destino está fuera de Colombia: esos vuelos se reportan normalmente en UTC.',
      ),
    ).toBeInTheDocument()
    guardar()
    expect(await screen.findByText('Vuelo registrado correctamente.')).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')[0]).toMatchObject({ referencia_horaria: 'COL' })
  })

  it('un vuelo nacional puede reportarse en UTC si se elige', async () => {
    renderizar()
    await llenarVuelo()
    expect(
      screen.getByText(
        'Vuelos nacionales en hora local Colombia; internacionales o fuera del país en UTC.',
      ),
    ).toBeInTheDocument()
    fireEvent.change(referencia(), { target: { value: 'UTC' } })
    expect(marcaDe('Hora despegue')).toHaveTextContent('UTC')
    guardar()
    expect(await screen.findByText('Vuelo registrado correctamente.')).toBeInTheDocument()
    expect(controlSimulado.filas('vuelos')[0]).toMatchObject({
      origen: 'SKAR',
      referencia_horaria: 'UTC',
    })
  })
})

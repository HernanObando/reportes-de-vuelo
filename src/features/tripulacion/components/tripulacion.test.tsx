import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom'
import { fechaEnBogota } from '@/domain/tiempos'
import { sumarMeses } from '@/domain/vencimientos'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { TAMANO_MAXIMO_ARCHIVO_BYTES } from '@/shared/utils/archivos'
import { escribirTiempo, valorDelTiempo } from '@/test/tiempo'
import { BUCKET_CERTIFICADOS } from '../types'
import { FichaTripulantePage } from './FichaTripulantePage'
import { MiFichaPage } from './MiFichaPage'
import { NuevoTripulantePage } from './NuevoTripulantePage'
import { TableroOperacionesPage } from './TableroOperacionesPage'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

const hoy = fechaEnBogota(new Date())

/** Rutas como en src/app/rutas.tsx (sin el layout ni el control de rol, probados aparte). */
function renderizar(ruta: string, rol: RolPrueba = 'director', perfil = {}) {
  controlSimulado.conSesion(rol, perfil)
  const router = createMemoryRouter(
    [
      {
        path: '/direccion',
        element: (
          <>
            <h1>Dirección</h1>
            <Outlet />
          </>
        ),
        children: [
          { index: true, element: <TableroOperacionesPage /> },
          { path: 'tripulantes/nuevo', element: <NuevoTripulantePage /> },
          { path: 'tripulantes/:id', element: <FichaTripulantePage /> },
        ],
      },
      { path: '/mis-datos', element: <MiFichaPage /> },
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

/**
 * Ana (piloto): médico que vence en 2 meses → ámbar.
 * Beto (copiloto): CRM vencido → rojo.
 * Carla (operadora, inactiva): CRM vencido, pero no genera alerta.
 */
function sembrarTripulacion() {
  controlSimulado.sembrar('tripulantes', [
    {
      id: 't-ana',
      nombre: 'Ana Rojas',
      cargo: 'piloto',
      documento_identidad: '111',
      fecha_vinculacion: '2020-01-15',
      activo: true,
    },
    {
      id: 't-beto',
      nombre: 'Beto Díaz',
      cargo: 'copiloto',
      documento_identidad: null,
      fecha_vinculacion: null,
      activo: true,
    },
    {
      id: 't-carla',
      nombre: 'Carla Gómez',
      cargo: 'operador',
      documento_identidad: null,
      fecha_vinculacion: null,
      activo: false,
    },
  ])
  controlSimulado.sembrar('tripulante_certificados', [
    {
      id: 'c-ana-med',
      tripulante_id: 't-ana',
      tipo: 'medico',
      fecha: sumarMeses(hoy, -10),
      vigencia_meses: 12,
    },
    {
      id: 'c-beto-crm',
      tripulante_id: 't-beto',
      tipo: 'crm',
      fecha: sumarMeses(hoy, -25),
      vigencia_meses: null,
    },
    {
      id: 'c-carla-crm',
      tripulante_id: 't-carla',
      tipo: 'crm',
      fecha: sumarMeses(hoy, -30),
      vigencia_meses: null,
    },
  ])
  controlSimulado.sembrar('adjuntos', [
    {
      id: 'a-ana',
      bucket: BUCKET_CERTIFICADOS,
      certificado_id: 'c-ana-med',
      ruta: 'c-ana-med/uuid-medico.pdf',
      nombre_archivo: 'medico-ana.pdf',
      tipo_mime: 'application/pdf',
      tamano_bytes: 2048,
    },
  ])
  controlSimulado.sembrarArchivos(BUCKET_CERTIFICADOS, ['c-ana-med/uuid-medico.pdf'])
}

/** Flota: HK5094 (B200) y HK777 (sin modelo) activas; HK4000 (C208) inactiva. */
function sembrarFlota() {
  const aeronave = (id: string, matricula: string, modelo: string | null, activa: boolean) => ({
    id,
    matricula,
    modelo,
    intervalo_servicio_min: 6000,
    horas_iniciales_min: 0,
    servicio_base_min: 0,
    activa,
  })
  controlSimulado.sembrar('aeronaves', [
    aeronave('av-5094', 'HK5094', 'B200', true),
    aeronave('av-777', 'HK777', null, true),
    aeronave('av-4000', 'HK4000', 'C208', false),
  ])
}

const filasDeTabla = (nombre: string) =>
  within(screen.getByRole('table', { name: nombre }))
    .getAllByRole('row')
    .slice(1)

beforeEach(() => controlSimulado.reiniciar())

describe('Tablero de operaciones', () => {
  it('alertas: rojos primero, con texto; los inactivos no generan alerta', async () => {
    sembrarTripulacion()
    renderizar('/direccion')
    const alertas = await screen.findByRole('region', { name: 'Alertas de vencimiento (2)' })
    const filas = within(alertas).getAllByRole('row').slice(1)
    expect(filas[0]).toHaveTextContent('Beto Díaz')
    expect(filas[0]).toHaveTextContent(`Venc. ${fechaParaMostrar(sumarMeses(hoy, -1))} · vencido`)
    expect(filas[0]).toHaveTextContent(/Venc\. \d{2}\/\d{2}\/\d{4} · vencido/)
    expect(filas[1]).toHaveTextContent('Ana Rojas')
    expect(filas[1]).toHaveTextContent('Certificado médico')
    expect(filas[1]).toHaveTextContent('vence en 2 meses o menos')
    expect(alertas).not.toHaveTextContent('Carla')
  })

  it('filtros por cargo con conteos', async () => {
    sembrarTripulacion()
    renderizar('/direccion')
    const filtros = await screen.findByRole('group', { name: 'Filtrar por cargo' })
    const nombres = within(filtros)
      .getAllByRole('button')
      .map((b) => b.textContent)
    expect(nombres).toEqual([
      'Todos (3)',
      'Pilotos (1)',
      'Copilotos (1)',
      'Operadores (1)',
      'Despachadores (0)',
    ])
    expect(within(filtros).getByRole('button', { name: 'Todos (3)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await screen.findByRole('table', { name: 'Tripulantes' })
    expect(filasDeTabla('Tripulantes')).toHaveLength(3)

    fireEvent.click(within(filtros).getByRole('button', { name: 'Copilotos (1)' }))
    expect(within(filtros).getByRole('button', { name: 'Copilotos (1)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(filasDeTabla('Tripulantes').map((f) => f.textContent)).toEqual([
      expect.stringContaining('Beto Díaz'),
    ])
    expect(screen.getByRole('region', { name: 'Alertas de vencimiento (1)' })).toBeInTheDocument()

    fireEvent.click(within(filtros).getByRole('button', { name: 'Despachadores (0)' }))
    expect(screen.getByText('No hay despachadores registrados.')).toBeInTheDocument()
  })

  it('la lista muestra el estado y el resumen de vencimientos', async () => {
    sembrarTripulacion()
    renderizar('/direccion')
    await screen.findByRole('table', { name: 'Tripulantes' })
    const [ana, beto, carla] = filasDeTabla('Tripulantes')
    expect(ana).toHaveTextContent('1 en ámbar')
    expect(ana).toHaveTextContent('15/01/2020') // fecha de vinculación en DD/MM/AAAA
    expect(beto).toHaveTextContent('1 en rojo')
    expect(carla).toHaveTextContent('Inactivo')
    expect(within(ana).getByRole('link', { name: 'Ana Rojas' })).toHaveAttribute(
      'href',
      '/direccion/tripulantes/t-ana',
    )
  })

  it('sin tripulantes: estado vacío con la acción de crear', async () => {
    renderizar('/direccion')
    expect(await screen.findByText('Aún no hay tripulantes registrados.')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '+ Nuevo tripulante' }).length).toBeGreaterThan(0)
  })

  it('error al cargar: mensaje en español y Reintentar', async () => {
    controlSimulado.fallar('tripulantes', 'select', errorPostgrest('42501'))
    renderizar('/direccion')
    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('No tienes permiso para ver la tripulación.')
    fireEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Aún no hay tripulantes registrados.')).toBeInTheDocument()
  })
})

describe('Crear y editar', () => {
  it('crear: valida el nombre, guarda y abre la ficha nueva', async () => {
    const router = renderizar('/direccion')
    fireEvent.click((await screen.findAllByRole('link', { name: '+ Nuevo tripulante' }))[0])
    const boton = await screen.findByRole('button', { name: 'Crear tripulante' })

    fireEvent.click(boton)
    expect(await screen.findByText('Escribe el nombre completo.')).toBeInTheDocument()
    expect(controlSimulado.filas('tripulantes')).toEqual([])

    fireEvent.change(screen.getByLabelText('Nombre completo'), { target: { value: 'Diana Pérez' } })
    fireEvent.change(screen.getByLabelText('Cargo'), { target: { value: 'despachador' } })
    fireEvent.change(screen.getByLabelText('Fecha de vinculación'), {
      target: { value: '2025-03-01' },
    })
    fireEvent.click(boton)

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Diana Pérez' }),
    ).toBeInTheDocument()
    const [fila] = controlSimulado.filas('tripulantes')
    expect(fila).toMatchObject({
      nombre: 'Diana Pérez',
      cargo: 'despachador',
      fecha_vinculacion: '2025-03-01',
      activo: true,
    })
    expect(router.state.location.pathname).toBe(`/direccion/tripulantes/${fila.id}`)
    expect(screen.getByRole('status')).toHaveTextContent('Tripulante creado.')
  })

  it('editar datos generales y desactivar', async () => {
    sembrarTripulacion()
    renderizar('/direccion/tripulantes/t-ana')
    const documento = await screen.findByLabelText('Documento de identidad')
    expect(documento).toHaveValue('111')
    fireEvent.change(documento, { target: { value: '222' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Activo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar datos' }))

    expect(await screen.findByText('Datos guardados.')).toBeInTheDocument()
    expect(controlSimulado.filas('tripulantes').find((t) => t.id === 't-ana')).toMatchObject({
      documento_identidad: '222',
      activo: false,
    })
    expect(await screen.findByText('Inactivo')).toBeInTheDocument()
  })

  it('licencia: agregar en su propio diálogo', async () => {
    sembrarTripulacion()
    renderizar('/direccion/tripulantes/t-beto')
    fireEvent.click(await screen.findByRole('button', { name: '+ Agregar licencia' }))
    const dialogo = screen.getByRole('dialog', { name: 'Agregar licencia' })

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(
      await within(dialogo).findByText('Escribe el tipo o el número de la licencia.'),
    ).toBeInTheDocument()

    fireEvent.change(within(dialogo).getByLabelText('Tipo de licencia'), {
      target: { value: 'PCA' },
    })
    fireEvent.change(within(dialogo).getByLabelText('Número'), { target: { value: '4455' } })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const licencias = screen.getByRole('region', { name: 'Licencias' })
    expect(await within(licencias).findByText('PCA · 4455')).toBeInTheDocument()
  })

  it('certificado: chequeo exige aeronave (de la flota) y vigencia; al guardar muestra su vencimiento', async () => {
    sembrarTripulacion()
    sembrarFlota()
    renderizar('/direccion/tripulantes/t-beto')
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar: Chequeo de vuelo' }))
    const dialogo = screen.getByRole('dialog', { name: 'Agregar: Chequeo de vuelo' })

    // La aeronave se elige de la flota activa: matrículas (con su modelo) y modelos.
    const aeronave = await within(dialogo).findByLabelText('Aeronave')
    expect(
      within(aeronave)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['(Seleccione)', 'HK5094 · B200', 'HK777', 'Modelo B200'])

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(await within(dialogo).findByText('Elige la aeronave.')).toBeInTheDocument()
    expect(within(dialogo).getByText('Escribe la fecha.')).toBeInTheDocument()
    expect(within(dialogo).getByText('Elige la vigencia.')).toBeInTheDocument()

    const fecha = sumarMeses(hoy, -1)
    fireEvent.change(aeronave, { target: { value: 'B200' } })
    fireEvent.change(within(dialogo).getByLabelText('Posición'), { target: { value: 'Copiloto' } })
    fireEvent.change(within(dialogo).getByLabelText('Fecha del chequeo'), {
      target: { value: fecha },
    })
    fireEvent.change(within(dialogo).getByLabelText('Vigencia'), { target: { value: '6' } })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const chequeos = screen.getByRole('region', { name: 'Chequeos de vuelo' })
    expect(await within(chequeos).findByText('B200 · Copiloto')).toBeInTheDocument()
    expect(
      within(chequeos).getByText(`Venc. ${fechaParaMostrar(sumarMeses(fecha, 6))}`),
    ).toBeInTheDocument()
    expect(
      within(chequeos).getByText(`Fecha: ${fechaParaMostrar(fecha)} · Vigencia: 6 meses`),
    ).toBeInTheDocument()
    expect(
      controlSimulado.filas('tripulante_certificados').find((c) => c.tipo === 'chequeo_vuelo'),
    ).toMatchObject({
      tripulante_id: 't-beto',
      equipo: 'B200',
      posicion: 'Copiloto',
      vigencia_meses: 6,
    })
  })

  it('curso de tierra: el equipo se elige de la flota; un valor escrito a mano antes se conserva', async () => {
    sembrarTripulacion()
    sembrarFlota()
    controlSimulado.sembrar('tripulante_certificados', [
      {
        id: 'c-ana-tierra',
        tripulante_id: 't-ana',
        tipo: 'curso_tierra',
        fecha: sumarMeses(hoy, -3),
        equipo: 'King Air 200',
      },
    ])
    renderizar('/direccion/tripulantes/t-ana')
    const tierra = await screen.findByRole('region', { name: 'Cursos de tierra' })
    fireEvent.click(within(tierra).getByRole('button', { name: /^Editar/ }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar: Curso de tierra' })

    const equipo = await within(dialogo).findByLabelText('Equipo')
    expect(equipo).toHaveValue('King Air 200')
    expect(
      within(equipo)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      '(Seleccione)',
      'HK5094 · B200',
      'HK777',
      'Modelo B200',
      'King Air 200 (fuera de la flota activa)',
    ])

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
      controlSimulado.filas('tripulante_certificados').find((c) => c.id === 'c-ana-tierra'),
    ).toMatchObject({ equipo: 'King Air 200' })
  })

  it('sin aeronaves activas, la lista lo explica', async () => {
    sembrarTripulacion()
    renderizar('/direccion/tripulantes/t-beto')
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar: Chequeo de vuelo' }))
    const dialogo = screen.getByRole('dialog', { name: 'Agregar: Chequeo de vuelo' })
    expect(await within(dialogo).findByLabelText('Aeronave')).toHaveAccessibleDescription(
      'No hay aeronaves activas en la flota. El administrador las agrega en Mantenimiento.',
    )
  })

  it('el certificado más antiguo del mismo grupo se marca como histórico', async () => {
    sembrarTripulacion()
    controlSimulado.sembrar('tripulante_certificados', [
      { tripulante_id: 't-ana', tipo: 'medico', fecha: sumarMeses(hoy, -22), vigencia_meses: 12 },
    ])
    renderizar('/direccion/tripulantes/t-ana')
    const medico = await screen.findByRole('region', { name: 'Certificado médico' })
    expect(within(medico).getAllByRole('listitem').length).toBeGreaterThanOrEqual(2)
    expect(within(medico).getByText('Histórico: hay uno más reciente')).toBeInTheDocument()
    expect(within(medico).getByText(/vence en 2 meses o menos/)).toBeInTheDocument()
  })
})

describe('Adjuntos en la ficha', () => {
  it('adjuntar un PDF, verlo (URL firmada en ventana nueva) y quitarlo con confirmación', async () => {
    sembrarTripulacion()
    const ventana = { opener: {}, location: { href: '' }, close: vi.fn() }
    const abrir = vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window)
    renderizar('/direccion/tripulantes/t-beto')

    const crm = await screen.findByRole('region', { name: 'Curso CRM' })
    const entrada = within(crm).getByLabelText(/^Adjuntar soporte: Curso CRM/)
    expect(entrada).toHaveAttribute('accept', 'application/pdf,image/jpeg,image/png')
    const archivo = new File(['%PDF-1.4'], 'CRM Beto.pdf', { type: 'application/pdf' })
    fireEvent.change(entrada, { target: { files: [archivo] } })

    expect(await screen.findByText('Se adjuntó «CRM Beto.pdf».')).toBeInTheDocument()
    expect(await within(crm).findByText('CRM Beto.pdf')).toBeInTheDocument()
    expect(controlSimulado.archivos(BUCKET_CERTIFICADOS)).toEqual(
      expect.arrayContaining([expect.stringMatching(/^c-beto-crm\/.+-CRM-Beto\.pdf$/)]),
    )

    fireEvent.click(within(crm).getByRole('button', { name: 'Ver CRM Beto.pdf' }))
    expect(abrir).toHaveBeenCalledWith('', '_blank')
    await waitFor(() => expect(ventana.location.href).toContain('expira=60'))
    expect(ventana.opener).toBeNull()

    fireEvent.click(within(crm).getByRole('button', { name: 'Quitar CRM Beto.pdf' }))
    const confirmacion = screen.getByRole('dialog', { name: 'Quitar archivo' })
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Quitar' }))
    expect(await screen.findByText('Se quitó «CRM Beto.pdf».')).toBeInTheDocument()
    expect(controlSimulado.archivos(BUCKET_CERTIFICADOS)).toEqual(['c-ana-med/uuid-medico.pdf'])
    abrir.mockRestore()
  })

  it('rechaza un archivo que no es PDF, JPG ni PNG', async () => {
    sembrarTripulacion()
    renderizar('/direccion/tripulantes/t-beto')
    const crm = await screen.findByRole('region', { name: 'Curso CRM' })
    fireEvent.change(within(crm).getByLabelText(/Adjuntar soporte/), {
      target: { files: [new File(['x'], 'notas.txt', { type: 'text/plain' })] },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '«notas.txt»: Solo se aceptan archivos PDF, JPG o PNG.',
    )
  })

  it('rechaza un archivo de más de 10 MB sin subirlo; el límite se ve junto al selector', async () => {
    sembrarTripulacion()
    renderizar('/direccion/tripulantes/t-beto')
    const crm = await screen.findByRole('region', { name: 'Curso CRM' })
    const entrada = within(crm).getByLabelText(/Adjuntar soporte/)
    expect(entrada).toHaveAccessibleDescription('PDF, JPG o PNG. Máximo 10 MB por archivo.')

    const grande = new File(['%PDF-1.4'], 'grande.pdf', { type: 'application/pdf' })
    Object.defineProperty(grande, 'size', { value: TAMANO_MAXIMO_ARCHIVO_BYTES + 1 })
    fireEvent.change(entrada, { target: { files: [grande] } })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '«grande.pdf»: El archivo supera el límite de 10 MB.',
    )
    expect(controlSimulado.archivos(BUCKET_CERTIFICADOS)).toEqual(['c-ana-med/uuid-medico.pdf'])
  })
})

describe('Eliminar tripulante', () => {
  it('pide confirmación, elimina y vuelve al tablero', async () => {
    sembrarTripulacion()
    const router = renderizar('/direccion/tripulantes/t-beto')
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar tripulante' }))
    const dialogo = screen.getByRole('dialog', { name: 'Eliminar tripulante' })
    expect(dialogo).toHaveTextContent('¿Eliminar a Beto Díaz?')
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))

    expect(await screen.findByText('Se eliminó a Beto Díaz.')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.pathname).toBe('/direccion'))
    expect(controlSimulado.filas('tripulantes').map((t) => t.id)).toEqual(['t-ana', 't-carla'])
  })

  it('si tiene vuelos o usuario vinculado, explica que se puede desactivar', async () => {
    sembrarTripulacion()
    controlSimulado.fallar('tripulantes', 'delete', errorPostgrest('23503'))
    renderizar('/direccion/tripulantes/t-ana')
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar tripulante' }))
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Eliminar tripulante' })).getByRole('button', {
        name: 'Eliminar',
      }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Puedes desactivarlo')
    expect(controlSimulado.filas('tripulantes')).toHaveLength(3)
  })
})

describe('Usuario vinculado', () => {
  it('muestra el usuario de la aplicación vinculado (solo lectura)', async () => {
    sembrarTripulacion()
    controlSimulado.registrar('piloto', { tripulante_id: 't-ana' })
    renderizar('/direccion/tripulantes/t-ana')
    expect(await screen.findByText('Prueba Piloto · Piloto · activo')).toBeInTheDocument()
  })

  it('o indica que no tiene', async () => {
    sembrarTripulacion()
    renderizar('/direccion/tripulantes/t-beto')
    expect(await screen.findByText('Sin usuario vinculado.')).toBeInTheDocument()
  })
})

describe('Mis Datos (piloto)', () => {
  it('ve su propia ficha en solo lectura, con alertas y adjuntos para ver', async () => {
    sembrarTripulacion()
    renderizar('/mis-datos', 'piloto', { tripulante_id: 't-ana' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Mis Datos' })).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Generar certificado de horas' }),
    ).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: 'Ana Rojas' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Alertas de vencimiento (1)' })).toBeInTheDocument()
    expect(screen.getByText('111')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver medico-ana.pdf' })).toBeInTheDocument()

    // La ficha no tiene campos: el único es el destinatario del certificado de horas.
    expect(screen.getAllByRole('textbox')).toEqual([screen.getByLabelText('Destinatario')])
    expect(
      screen.queryByRole('button', { name: /Editar|Eliminar|Agregar|Guardar|Quitar/ }),
    ).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Adjuntar soporte/)).not.toBeInTheDocument()
    expect(screen.queryByText('Beto Díaz')).not.toBeInTheDocument()
  })

  it('sin ficha vinculada: mensaje claro', async () => {
    renderizar('/mis-datos', 'piloto', { tripulante_id: 't-no-existe' })
    expect(await screen.findByText('No se encontró tu ficha de tripulante.')).toBeInTheDocument()
  })
})

describe('Horas de la última bitácora', () => {
  const filaPrevias = {
    id: 'hp-ana',
    tripulante_id: 't-ana',
    fecha_corte: '2026-11-30',
    copiloto_dia_min: 0,
    copiloto_noche_min: 0,
    copiloto_instrumentos_min: 0,
    autonomo_dia_min: 75030,
    autonomo_noche_min: 90,
    autonomo_instrumentos_min: 0,
    simulador_min: 0,
    escuela_doble_comando_min: 0,
    escuela_solo_min: 0,
    escuela_noche_min: 0,
    escuela_instrumentos_sim_min: 0,
    tiempo_total_min: 75200,
  }
  const tarjeta = () => screen.getByRole('region', { name: 'Horas de la última bitácora' })

  it('el director las registra: fecha de la última bitácora y horas por columna', async () => {
    sembrarTripulacion()
    renderizar('/direccion/tripulantes/t-beto')
    await screen.findByRole('button', { name: 'Guardar horas de la última bitácora' })
    const seccion = tarjeta()
    fireEvent.change(within(seccion).getByLabelText('Fecha de la última bitácora'), {
      target: { value: '2026-11-30' },
    })
    escribirTiempo('Copiloto · Noche (HH:MM)', '12:30', seccion)
    escribirTiempo('Tiempo total (HH:MM)', '1250:05', seccion)
    fireEvent.click(
      within(seccion).getByRole('button', { name: 'Guardar horas de la última bitácora' }),
    )

    expect(await screen.findByText('Horas de la última bitácora guardadas.')).toBeInTheDocument()
    const [fila] = controlSimulado.filas('horas_previas_tripulante')
    expect(fila).toMatchObject({
      tripulante_id: 't-beto',
      fecha_corte: '2026-11-30',
      copiloto_noche_min: 750,
      copiloto_dia_min: 0,
      tiempo_total_min: 75005,
    })
    expect(valorDelTiempo('Copiloto · Noche (HH:MM)', tarjeta())).toBe('12:30')
  })

  it('al volver a guardar actualiza la misma fila; la fecha vacía queda sin corte', async () => {
    sembrarTripulacion()
    controlSimulado.sembrar('horas_previas_tripulante', [filaPrevias])
    renderizar('/direccion/tripulantes/t-ana')
    await screen.findByRole('button', { name: 'Guardar horas de la última bitácora' })
    expect(valorDelTiempo('Autónomo · Día (HH:MM)', tarjeta())).toBe('1250:30')
    fireEvent.change(within(tarjeta()).getByLabelText('Fecha de la última bitácora'), {
      target: { value: '' },
    })
    escribirTiempo('Autónomo · Noche (HH:MM)', '', tarjeta())
    fireEvent.click(
      within(tarjeta()).getByRole('button', { name: 'Guardar horas de la última bitácora' }),
    )

    expect(await screen.findByText('Horas de la última bitácora guardadas.')).toBeInTheDocument()
    const filas = controlSimulado.filas('horas_previas_tripulante')
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject({
      tripulante_id: 't-ana',
      fecha_corte: null,
      autonomo_dia_min: 75030,
      autonomo_noche_min: 0,
    })
  })

  it('valida las horas antes de guardar', async () => {
    sembrarTripulacion()
    renderizar('/direccion/tripulantes/t-ana')
    await screen.findByRole('button', { name: 'Guardar horas de la última bitácora' })
    escribirTiempo('Simulador · Entrenador (HH:MM)', '10:75', tarjeta())
    fireEvent.click(
      within(tarjeta()).getByRole('button', { name: 'Guardar horas de la última bitácora' }),
    )
    expect(await within(tarjeta()).findByText('Los minutos van de 00 a 59')).toBeInTheDocument()
    expect(controlSimulado.filas('horas_previas_tripulante')).toHaveLength(0)
  })

  it('sin permiso: mensaje en español y no se guarda nada', async () => {
    sembrarTripulacion()
    controlSimulado.fallar('horas_previas_tripulante', 'upsert', errorPostgrest('42501'))
    renderizar('/direccion/tripulantes/t-ana')
    await screen.findByRole('button', { name: 'Guardar horas de la última bitácora' })
    fireEvent.click(
      within(tarjeta()).getByRole('button', { name: 'Guardar horas de la última bitácora' }),
    )
    expect(await within(tarjeta()).findByRole('alert')).toHaveTextContent(
      'Solo el director de operaciones o el administrador pueden cambiar las horas de la última bitácora.',
    )
    expect(controlSimulado.filas('horas_previas_tripulante')).toHaveLength(0)
  })

  it('error al cargarlas: mensaje y Reintentar', async () => {
    sembrarTripulacion()
    controlSimulado.fallar('horas_previas_tripulante', 'select', errorPostgrest('08006'))
    renderizar('/direccion/tripulantes/t-ana')
    expect(
      await screen.findByText('No se pudieron cargar las horas de la última bitácora'),
    ).toBeInTheDocument()
    fireEvent.click(within(tarjeta()).getByRole('button', { name: 'Reintentar' }))
    expect(
      await screen.findByRole('button', { name: 'Guardar horas de la última bitácora' }),
    ).toBeInTheDocument()
  })

  it('no aparecen en la ficha de un operador', async () => {
    sembrarTripulacion()
    renderizar('/direccion/tripulantes/t-carla')
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Carla Gómez' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Horas de la última bitácora')).not.toBeInTheDocument()
  })

  it('el piloto las ve en «Mis Datos» sin poder cambiarlas', async () => {
    sembrarTripulacion()
    controlSimulado.sembrar('horas_previas_tripulante', [filaPrevias])
    renderizar('/mis-datos', 'piloto', { tripulante_id: 't-ana' })
    expect(await screen.findByText('1250:30')).toBeInTheDocument()
    const seccion = tarjeta()
    expect(within(seccion).getByText('30/11/2026')).toBeInTheDocument()
    expect(within(seccion).getByText('1253:20')).toBeInTheDocument()
    expect(within(seccion).queryByRole('button')).not.toBeInTheDocument()
    expect(within(seccion).queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('el piloto sin horas de la última bitácora ve que cuentan como 00:00', async () => {
    sembrarTripulacion()
    renderizar('/mis-datos', 'piloto', { tripulante_id: 't-ana' })
    expect(
      await screen.findByText('Sin horas de la última bitácora registradas (cuentan como 00:00).'),
    ).toBeInTheDocument()
  })
})

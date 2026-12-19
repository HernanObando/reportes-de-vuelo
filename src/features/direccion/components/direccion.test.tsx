import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { ProveedorSesion } from '@/features/sesion'
import { ProveedorAvisos } from '@/shared/ui'
import { controlSimulado, errorPostgrest, type RolPrueba } from '@/test/supabaseSimulado'
import { AeropuertosPage } from './AeropuertosPage'
import { DireccionPage } from './DireccionPage'
import { coincideBusqueda } from './formato'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

// Quién entra a Dirección (director y admin) se prueba en src/app/acceso.test.tsx.
function renderizar(ruta = '/direccion/aeropuertos', rol: RolPrueba = 'director') {
  controlSimulado.conSesion(rol)
  const router = createMemoryRouter(
    [
      {
        path: '/direccion',
        element: <DireccionPage />,
        children: [
          { index: true, element: <p>Tablero</p> },
          { path: 'tripulantes/:id', element: <p>Ficha</p> },
          { path: 'horas', element: <p>Control de horas</p> },
          { path: 'programacion', element: <p>Programación del mes</p> },
          { path: 'combustible', element: <p>Combustible del mes</p> },
          { path: 'aeropuertos', element: <AeropuertosPage /> },
          { path: 'aerocivil/reportes', element: <p>Reportes Aerocivil</p> },
          { path: 'aerocivil/estadisticas', element: <p>Estadísticas Aerocivil</p> },
          { path: 'respaldos', element: <p>Respaldos</p> },
          { path: 'limpieza', element: <p>Limpieza</p> },
          { path: 'certificaciones', element: <p>Certificaciones de horas</p> },
          { path: 'documentos', element: <p>Documentos subidos</p> },
          { path: 'solicitudes', element: <p>Solicitudes de certificado</p> },
          { path: 'firmados', element: <p>Documentos firmados</p> },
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
      <ProveedorSesion>
        <ProveedorAvisos>
          <RouterProvider router={router} />
        </ProveedorAvisos>
      </ProveedorSesion>
    </QueryClientProvider>,
  )
  return router
}

function sembrarAeropuertos() {
  controlSimulado.sembrar('aeropuertos', [
    { id: 'ap-skbo', codigo_oaci: 'SKBO', descripcion: 'El Dorado, Bogotá', activo: true },
    { id: 'ap-skcl', codigo_oaci: 'SKCL', descripcion: 'Alfonso Bonilla, Cali', activo: false },
    {
      id: 'ap-skrg',
      codigo_oaci: 'SKRG',
      descripcion: 'José María Córdova, Rionegro',
      activo: true,
    },
  ])
}

const codigosVisibles = () =>
  within(screen.getByRole('table', { name: 'Aeropuertos' }))
    .getAllByRole('row')
    .slice(1)
    .map((f) => within(f).getAllByRole('cell')[0].textContent)

const fila = (codigo: string) =>
  within(screen.getByRole('table', { name: 'Aeropuertos' }))
    .getAllByRole('row')
    .find((f) => f.textContent?.startsWith(codigo)) as HTMLElement

beforeEach(() => controlSimulado.reiniciar())

describe('Secciones de Dirección', () => {
  it.each([
    ['/direccion', 'Tablero de operaciones'],
    ['/direccion/tripulantes/t-1', 'Tablero de operaciones'],
    ['/direccion/horas', 'Control de horas'],
    ['/direccion/programacion', 'Programación'],
    ['/direccion/combustible', 'Combustible'],
    ['/direccion/aeropuertos', 'Aeropuertos'],
    ['/direccion/aerocivil/reportes', 'Aerocivil'],
    ['/direccion/aerocivil/estadisticas', 'Aerocivil'],
    ['/direccion/certificaciones', 'Certificaciones'],
    ['/direccion/documentos', 'Documentos'],
    ['/direccion/solicitudes', 'Solicitudes de certificado'],
    ['/direccion/firmados', 'Documentos firmados'],
  ])('en %s la sección actual es «%s»', async (ruta, actual) => {
    controlSimulado.sembrar('solicitudes_certificado', [])
    renderizar(ruta)
    const secciones = await screen.findByRole('navigation', { name: 'Secciones de Dirección' })
    // Solo el Director de operaciones ve Solicitudes de certificado y Documentos firmados.
    await waitFor(() =>
      expect(
        within(secciones)
          .getAllByRole('link')
          .map((l) => l.getAttribute('href')),
      ).toEqual([
        '/direccion',
        '/direccion/horas',
        '/direccion/programacion',
        '/direccion/combustible',
        '/direccion/aeropuertos',
        '/direccion/aerocivil',
        '/direccion/certificaciones',
        '/direccion/documentos',
        '/direccion/solicitudes',
        '/direccion/firmados',
      ]),
    )
    expect(within(secciones).getByRole('link', { name: actual })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('el director ve el contador de solicitudes pendientes', async () => {
    controlSimulado.sembrar('solicitudes_certificado', [
      { id: 's1', estado: 'pendiente' },
      { id: 's2', estado: 'pendiente' },
      { id: 's3', estado: 'rechazada' },
    ])
    renderizar('/direccion')
    expect(
      await screen.findByRole(
        'link',
        { name: /^Solicitudes de certificado\s*2\s*pendientes$/ },
        {
          timeout: 3000,
        },
      ),
    ).toHaveAttribute('href', '/direccion/solicitudes')
  })

  it('el admin ve además Respaldos y Limpieza; el director no', async () => {
    renderizar('/direccion/respaldos', 'admin')
    const secciones = await screen.findByRole('navigation', { name: 'Secciones de Dirección' })
    await waitFor(() =>
      expect(
        within(secciones)
          .getAllByRole('link')
          .map((l) => l.getAttribute('href')),
      ).toEqual([
        '/direccion',
        '/direccion/horas',
        '/direccion/programacion',
        '/direccion/combustible',
        '/direccion/aeropuertos',
        '/direccion/aerocivil',
        '/direccion/certificaciones',
        '/direccion/documentos',
        '/direccion/respaldos',
        '/direccion/limpieza',
      ]),
    )
    expect(within(secciones).getByRole('link', { name: 'Respaldos' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('el director no ve Respaldos ni Limpieza en el menú de Dirección', async () => {
    renderizar('/direccion')
    const secciones = await screen.findByRole('navigation', { name: 'Secciones de Dirección' })
    expect(within(secciones).queryByRole('link', { name: 'Respaldos' })).not.toBeInTheDocument()
    expect(within(secciones).queryByRole('link', { name: 'Limpieza' })).not.toBeInTheDocument()
  })

  it('el enlace Aeropuertos lleva a la lista', async () => {
    const router = renderizar('/direccion')
    fireEvent.click(await screen.findByRole('link', { name: 'Aeropuertos' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/direccion/aeropuertos'))
  })
})

describe('Aeropuertos', () => {
  it('resalta los que se crearon al registrar un vuelo y no tienen descripción', async () => {
    sembrarAeropuertos()
    controlSimulado.sembrar('aeropuertos', [
      { id: 'ap-skbo', codigo_oaci: 'SKBO', descripcion: 'El Dorado, Bogotá', activo: true },
      { id: 'ap-zzqa', codigo_oaci: 'ZZQA', descripcion: 'Sin descripción', activo: true },
      { id: 'ap-zzqb', codigo_oaci: 'ZZQB', descripcion: 'Sin descripción', activo: true },
    ])
    renderizar()
    expect(
      await screen.findByText(
        /Hay 2 aeropuertos sin descripción: se crearon al registrar vuelos. Usa «Editar»/,
      ),
    ).toBeInTheDocument()
    expect(fila('ZZQA')).toHaveTextContent('Sin descripción')
    expect(fila('ZZQA').className).toMatch(/filaSinDescripcion/)
    expect(fila('SKBO').className).not.toMatch(/filaSinDescripcion/)

    // Al ponerle nombre deja de resaltarse.
    fireEvent.click(within(fila('ZZQA')).getByRole('button', { name: 'Editar ZZQA' }))
    fireEvent.change(await screen.findByLabelText('Descripción'), {
      target: { value: 'Aeródromo de prueba' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText(/Hay 1 aeropuerto sin descripción/)).toBeInTheDocument()
  })

  it('sin aeropuertos sin descripción no hay aviso', async () => {
    sembrarAeropuertos()
    renderizar()
    await screen.findByRole('region', { name: 'Aeropuertos (3)' })
    expect(screen.queryByText(/sin descripción:/)).not.toBeInTheDocument()
  })

  it('lista por código con su estado; busca por código o nombre sin tildes', async () => {
    sembrarAeropuertos()
    renderizar()
    expect(await screen.findByRole('region', { name: 'Aeropuertos (3)' })).toBeInTheDocument()
    expect(codigosVisibles()).toEqual(['SKBO', 'SKCL', 'SKRG'])
    expect(fila('SKCL')).toHaveTextContent('Inactivo')
    expect(fila('SKBO')).toHaveTextContent('Activo')

    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'bogota' } })
    expect(codigosVisibles()).toEqual(['SKBO'])
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'skr' } })
    expect(codigosVisibles()).toEqual(['SKRG'])
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'Leticia' } })
    expect(screen.getByText('Ningún aeropuerto coincide con «Leticia».')).toBeInTheDocument()
  })

  it('crear: valida el código OACI (4 letras) y lo guarda en mayúsculas', async () => {
    sembrarAeropuertos()
    renderizar()
    fireEvent.click(await screen.findByRole('button', { name: '+ Nuevo aeropuerto' }))
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo aeropuerto' })

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(
      await within(dialogo).findByText('El código OACI son 4 letras (A-Z), por ejemplo SKBO.'),
    ).toBeInTheDocument()
    expect(
      within(dialogo).getByText('Escribe el nombre y la ciudad del aeropuerto.'),
    ).toBeInTheDocument()

    for (const invalido of ['SKB', 'SK1O', 'SKÑO']) {
      fireEvent.change(within(dialogo).getByLabelText('Código OACI'), {
        target: { value: invalido },
      })
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
      expect(
        await within(dialogo).findByText('El código OACI son 4 letras (A-Z), por ejemplo SKBO.'),
      ).toBeInTheDocument()
    }

    fireEvent.change(within(dialogo).getByLabelText('Código OACI'), { target: { value: 'skmd' } })
    fireEvent.change(within(dialogo).getByLabelText('Descripción'), {
      target: { value: 'Olaya Herrera, Medellín' },
    })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Aeropuerto agregado.')).toBeInTheDocument()
    await waitFor(() => expect(codigosVisibles()).toEqual(['SKBO', 'SKCL', 'SKMD', 'SKRG']))
    expect(
      controlSimulado.filas('aeropuertos').find((a) => a.codigo_oaci === 'SKMD'),
    ).toMatchObject({ descripcion: 'Olaya Herrera, Medellín', activo: true })
  })

  it('crear un código repetido muestra el error en el diálogo', async () => {
    sembrarAeropuertos()
    controlSimulado.fallar('aeropuertos', 'insert', errorPostgrest('23505'))
    renderizar()
    fireEvent.click(await screen.findByRole('button', { name: '+ Nuevo aeropuerto' }))
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo aeropuerto' })
    fireEvent.change(within(dialogo).getByLabelText('Código OACI'), { target: { value: 'SKBO' } })
    fireEvent.change(within(dialogo).getByLabelText('Descripción'), { target: { value: 'Otro' } })
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(
      'Ya existe un aeropuerto con el código SKBO.',
    )
  })

  it('editar trae los valores y guarda los cambios', async () => {
    sembrarAeropuertos()
    renderizar()
    fireEvent.click(await screen.findByRole('button', { name: 'Editar SKCL' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar aeropuerto SKCL' })
    expect(within(dialogo).getByLabelText('Código OACI')).toHaveValue('SKCL')
    expect(within(dialogo).getByLabelText('Activo')).not.toBeChecked()
    fireEvent.change(within(dialogo).getByLabelText('Descripción'), {
      target: { value: 'Alfonso Bonilla Aragón, Cali' },
    })
    fireEvent.click(within(dialogo).getByLabelText('Activo'))
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Aeropuerto actualizado.')).toBeInTheDocument()
    await waitFor(() => expect(fila('SKCL')).toHaveTextContent('Alfonso Bonilla Aragón, Cali'))
    expect(fila('SKCL')).not.toHaveTextContent('Inactivo')
  })

  it('desactivar y activar desde la lista', async () => {
    sembrarAeropuertos()
    renderizar()
    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar SKBO' }))
    expect(await screen.findByText('SKBO quedó inactivo.')).toBeInTheDocument()
    await waitFor(() => expect(fila('SKBO')).toHaveTextContent('Inactivo'))
    fireEvent.click(screen.getByRole('button', { name: 'Activar SKBO' }))
    expect(await screen.findByText('SKBO quedó activo.')).toBeInTheDocument()
  })

  it('eliminar pide confirmación; con vuelos no se elimina y lo explica', async () => {
    sembrarAeropuertos()
    // La base rechaza el borrado del primer intento (clave foránea de vuelos); el segundo pasa.
    controlSimulado.fallar('aeropuertos', 'delete', errorPostgrest('23503'))
    renderizar()

    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar SKRG' }))
    let confirmacion = screen.getByRole('dialog', { name: 'Eliminar aeropuerto' })
    expect(confirmacion).toHaveTextContent('¿Eliminar SKRG (José María Córdova, Rionegro)?')
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Eliminar' }))
    expect(
      await screen.findByText(
        'No se puede eliminar SKRG: hay vuelos que lo usan como origen o destino. Desactívalo para que no se sugiera más.',
      ),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar SKCL' }))
    confirmacion = screen.getByRole('dialog', { name: 'Eliminar aeropuerto' })
    fireEvent.click(within(confirmacion).getByRole('button', { name: 'Eliminar' }))
    expect(await screen.findByText('Se eliminó SKCL.')).toBeInTheDocument()
    await waitFor(() => expect(codigosVisibles()).toEqual(['SKBO', 'SKRG']))
  })

  it('sin aeropuertos: estado vacío con el botón para agregar', async () => {
    renderizar()
    expect(await screen.findByText('Aún no hay aeropuertos registrados.')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: '+ Nuevo aeropuerto' })).toHaveLength(2)
  })

  it('error al cargar: mensaje y Reintentar', async () => {
    controlSimulado.fallar(
      'aeropuertos',
      'select',
      errorPostgrest('', 'TypeError: Failed to fetch'),
    )
    renderizar()
    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('No se pudieron cargar los aeropuertos')
    fireEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Aún no hay aeropuertos registrados.')).toBeInTheDocument()
  })
})

describe('coincideBusqueda', () => {
  const skbo = { codigoOaci: 'SKBO', descripcion: 'El Dorado, Bogotá' }
  it.each([
    ['', true],
    ['  ', true],
    ['skbo', true],
    ['BOGOTÁ', true],
    ['dorado', true],
    ['cali', false],
  ])('«%s» → %s', (texto, esperado) => {
    expect(coincideBusqueda(skbo, texto)).toBe(esperado)
  })
})

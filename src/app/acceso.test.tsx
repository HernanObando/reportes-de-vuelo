import { fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Providers } from './Providers'
import { rutas } from './rutas'
import {
  controlSimulado,
  supabaseSimulado,
  USUARIOS_PRUEBA,
  type RolPrueba,
} from '@/test/supabaseSimulado'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

function renderizarApp(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] })
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  )
  return router
}

const TITULO_DE_RUTA: Record<string, string> = {
  '/vuelo': 'Registrar vuelo',
  '/horas': 'Horas',
  '/mantenimiento': 'Mantenimiento',
  '/mis-datos': 'Mis Datos',
  '/historial': 'Historial de vuelos',
  '/historial/abc': 'Historial de vuelos',
  '/historial/abc/editar': 'Editar vuelo',
  '/mis-vuelos': 'Mis vuelos',
  '/mis-vuelos/abc': 'Mis vuelos',
  '/direccion': 'Dirección',
  '/direccion/tripulantes/nuevo': 'Dirección',
  '/direccion/aeropuertos': 'Dirección',
  '/direccion/horas': 'Dirección',
  '/direccion/combustible': 'Dirección',
  '/direccion/programacion': 'Dirección',
  '/direccion/certificaciones': 'Dirección',
  '/direccion/documentos': 'Dirección',
  '/direccion/aerocivil/estadisticas': 'Dirección',
  '/direccion/aerocivil/bases-de-datos': 'Dirección',
  '/direccion/aerocivil/importar': 'Dirección',
  '/mi-programacion': 'Mi programación',
  '/mantenimiento/av-1': 'Servicios · HK1',
  '/configuracion': 'Configuración',
}

// Las páginas se cargan en diferido (src/app/paginas.ts). Se descargan una vez antes de empezar: así
// la primera prueba de cada módulo no gasta su espera en transformar el código.
beforeAll(async () => {
  await Promise.all([
    import('@/features/aerocivil'),
    import('@/features/configuracion'),
    import('@/features/direccion'),
    import('@/features/horas'),
    import('@/features/mantenimiento'),
    import('@/features/programacion'),
    import('@/features/reportes'),
    import('@/features/tripulacion'),
    import('@/features/vuelos'),
  ])
})

beforeEach(() => {
  controlSimulado.reiniciar()
  controlSimulado.sembrar('aeronaves', [
    {
      id: 'av-1',
      matricula: 'HK1',
      modelo: null,
      intervalo_servicio_min: 3000,
      horas_iniciales_min: 0,
      servicio_base_min: 0,
      servicio_base_inicial_min: 0,
      activa: true,
    },
  ])
})

describe('Sin sesión', () => {
  it('una dirección que no existe dice «Página no encontrada»', async () => {
    const avisos = vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderizarApp('/no-existe')
    expect(await screen.findByRole('alert')).toHaveTextContent('Página no encontrada')
    expect(screen.getByRole('link', { name: 'Ir al inicio' })).toHaveAttribute('href', '/')
    avisos.mockRestore()
  })

  it.each(['/', '/vuelo', '/direccion', '/configuracion'])(
    'la ruta %s redirige a /login',
    async (ruta) => {
      const router = renderizarApp(ruta)
      expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/login')
    },
  )

  it('tras iniciar sesión vuelve a la ruta que se pidió', async () => {
    controlSimulado.registrar('director')
    const router = renderizarApp('/direccion')
    await screen.findByRole('heading', { name: 'Iniciar sesión' })

    fireEvent.change(screen.getByLabelText('Correo'), {
      target: { value: USUARIOS_PRUEBA.director.correo },
    })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'clave-de-prueba' } })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('heading', { name: 'Dirección' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/direccion')
  })
})

describe('Menú lateral por rol', () => {
  it.each<[RolPrueba, string[]]>([
    ['piloto', ['Vuelo', 'Mis vuelos', 'Mi programación', 'Horas', 'Mantenimiento', 'Mis Datos']],
    ['director', ['Vuelo', 'Horas', 'Mantenimiento', 'Historial', 'Dirección', 'Configuración']],
    ['admin', ['Vuelo', 'Horas', 'Mantenimiento', 'Historial', 'Dirección', 'Configuración']],
  ])('%s ve solo sus opciones', async (rol, esperadas) => {
    controlSimulado.conSesion(rol)
    renderizarApp('/vuelo')
    const menu = await screen.findByRole('navigation', { name: 'Menú principal' })
    const enlaces = within(menu)
      .getAllByRole('link')
      .map((enlace) => enlace.textContent)
    expect(enlaces).toEqual(esperadas)
  })
})

describe('Rutas por rol', () => {
  it.each<[RolPrueba, string, boolean]>([
    ['piloto', '/vuelo', true],
    ['piloto', '/horas', true],
    ['piloto', '/mantenimiento', true],
    ['piloto', '/mantenimiento/av-1', true],
    ['piloto', '/mis-datos', true],
    ['piloto', '/mis-vuelos', true],
    ['piloto', '/historial', false],
    ['piloto', '/historial/abc', false],
    ['piloto', '/historial/abc/editar', false],
    ['piloto', '/direccion', false],
    ['piloto', '/direccion/tripulantes/nuevo', false],
    ['piloto', '/direccion/aeropuertos', false],
    ['piloto', '/direccion/horas', false],
    ['piloto', '/direccion/combustible', false],
    ['piloto', '/direccion/programacion', false],
    ['piloto', '/direccion/certificaciones', false],
    ['piloto', '/direccion/documentos', false],
    ['piloto', '/direccion/aerocivil/estadisticas', false],
    ['piloto', '/direccion/aerocivil/bases-de-datos', false],
    ['piloto', '/direccion/aerocivil/importar', false],
    ['piloto', '/mi-programacion', true],
    ['piloto', '/configuracion', false],
    ['director', '/vuelo', true],
    ['director', '/horas', true],
    ['director', '/mantenimiento', true],
    ['director', '/historial', true],
    ['director', '/mis-vuelos', false],
    ['director', '/mis-vuelos/abc', false],
    ['director', '/direccion', true],
    ['director', '/direccion/aeropuertos', true],
    ['director', '/direccion/horas', true],
    ['director', '/direccion/combustible', true],
    ['director', '/direccion/programacion', true],
    ['director', '/direccion/certificaciones', true],
    ['director', '/direccion/documentos', true],
    ['director', '/direccion/aerocivil/estadisticas', true],
    ['director', '/direccion/aerocivil/bases-de-datos', true],
    ['director', '/mi-programacion', false],
    ['director', '/mantenimiento/av-1', true],
    ['director', '/configuracion', true],
    ['director', '/mis-datos', false],
    ['admin', '/vuelo', true],
    ['admin', '/historial', true],
    ['admin', '/mis-vuelos', false],
    ['admin', '/mantenimiento', true],
    ['admin', '/mantenimiento/av-1', true],
    ['admin', '/direccion', true],
    ['admin', '/direccion/aeropuertos', true],
    ['admin', '/direccion/horas', true],
    ['admin', '/direccion/combustible', true],
    ['admin', '/direccion/programacion', true],
    ['admin', '/direccion/certificaciones', true],
    ['admin', '/direccion/documentos', true],
    ['admin', '/direccion/aerocivil/estadisticas', true],
    ['admin', '/direccion/aerocivil/bases-de-datos', true],
    ['admin', '/direccion/aerocivil/importar', true],
    ['admin', '/mi-programacion', false],
    ['admin', '/configuracion', true],
    ['admin', '/mis-datos', false],
  ])('%s en %s: permitido = %s', async (rol, ruta, permitido) => {
    controlSimulado.conSesion(rol)
    renderizarApp(ruta)
    if (permitido) {
      expect(await screen.findByRole('heading', { name: TITULO_DE_RUTA[ruta] })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'No tienes acceso' })).not.toBeInTheDocument()
    } else {
      expect(await screen.findByRole('heading', { name: 'No tienes acceso' })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: TITULO_DE_RUTA[ruta] })).not.toBeInTheDocument()
    }
  })
})

describe('Mis Datos: la dirección anterior /mi-ficha', () => {
  it('redirige a /mis-datos', async () => {
    controlSimulado.conSesion('piloto')
    const router = renderizarApp('/mi-ficha')
    expect(await screen.findByRole('heading', { name: 'Mis Datos' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/mis-datos')
  })
})

describe('Respaldos, Limpieza e Importar Excel (solo admin)', () => {
  it.each([
    ['/direccion/respaldos', 'Respaldo completo'],
    ['/direccion/limpieza', 'Limpieza de archivos huérfanos'],
    ['/direccion/aerocivil/importar', '1. Archivo de Excel'],
  ])('%s: el admin la abre', async (ruta, titulo) => {
    controlSimulado.conSesion('admin')
    renderizarApp(ruta)
    expect(await screen.findByRole('heading', { name: titulo })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'No tienes acceso' })).not.toBeInTheDocument()
  })

  it.each([
    ['director', '/direccion/respaldos', 'Respaldo completo'],
    ['director', '/direccion/limpieza', 'Limpieza de archivos huérfanos'],
    ['director', '/direccion/aerocivil/importar', '1. Archivo de Excel'],
    ['piloto', '/direccion/respaldos', 'Respaldo completo'],
    ['piloto', '/direccion/limpieza', 'Limpieza de archivos huérfanos'],
  ] as const)('%s en %s: no tiene acceso, ni escribiendo la URL', async (rol, ruta, titulo) => {
    controlSimulado.conSesion(rol)
    renderizarApp(ruta)
    expect(await screen.findByRole('heading', { name: 'No tienes acceso' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: titulo })).not.toBeInTheDocument()
  })
})

describe('Solicitudes de certificado y Documentos firmados (solo el Director de operaciones)', () => {
  it.each([
    ['/direccion/solicitudes', 'Solicitudes de certificado firmado'],
    ['/direccion/firmados', 'Documentos firmados'],
  ])('%s: el director la abre', async (ruta, titulo) => {
    controlSimulado.conSesion('director')
    renderizarApp(ruta)
    expect(await screen.findByRole('heading', { name: titulo })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'No tienes acceso' })).not.toBeInTheDocument()
  })

  it.each([
    ['admin', '/direccion/solicitudes', 'Solicitudes de certificado firmado'],
    ['admin', '/direccion/firmados', 'Documentos firmados'],
    ['piloto', '/direccion/solicitudes', 'Solicitudes de certificado firmado'],
    ['piloto', '/direccion/firmados', 'Documentos firmados'],
  ] as const)('%s en %s: no tiene acceso, ni escribiendo la URL', async (rol, ruta, titulo) => {
    controlSimulado.conSesion(rol)
    renderizarApp(ruta)
    expect(await screen.findByRole('heading', { name: 'No tienes acceso' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: titulo })).not.toBeInTheDocument()
  })
})

describe('Encabezado', () => {
  it('muestra nombre, correo y rol, y "Cerrar sesión" lleva a /login', async () => {
    controlSimulado.conSesion('director')
    const router = renderizarApp('/vuelo')
    const encabezado = await screen.findByRole('banner')

    expect(within(encabezado).getByText(USUARIOS_PRUEBA.director.nombre)).toBeInTheDocument()
    expect(within(encabezado).getByText(USUARIOS_PRUEBA.director.correo)).toBeInTheDocument()
    expect(within(encabezado).getByText('Director')).toBeInTheDocument()

    fireEvent.click(within(encabezado).getByRole('button', { name: 'Cerrar sesión' }))

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(supabaseSimulado.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(router.state.location.pathname).toBe('/login')
  })
})

describe('Usuario sin rol, sin perfil o desactivado', () => {
  it('sin rol: muestra el mensaje y permite cerrar sesión', async () => {
    controlSimulado.conSesion('piloto', { rol: null, tripulante_id: null })
    renderizarApp('/vuelo')

    expect(
      await screen.findByText('Tu usuario no tiene rol asignado, contacta al administrador.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Menú principal' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
  })

  it('sin perfil: muestra el mismo mensaje', async () => {
    controlSimulado.conSesionSinPerfil()
    renderizarApp('/vuelo')
    expect(
      await screen.findByText('Tu usuario no tiene rol asignado, contacta al administrador.'),
    ).toBeInTheDocument()
  })

  it('desactivado: muestra que el usuario está desactivado', async () => {
    controlSimulado.conSesion('director', { activo: false })
    renderizarApp('/direccion')
    expect(
      await screen.findByText('Tu usuario está desactivado, contacta al administrador.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Dirección' })).not.toBeInTheDocument()
  })
})

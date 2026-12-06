import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Layout } from './Layout'
import { menuDelRol } from './navegacion'
import { Providers } from './Providers'
import { controlSimulado } from '@/test/supabaseSimulado'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

beforeEach(() => controlSimulado.reiniciar())

describe('Menú: íconos', () => {
  it('cada opción de cada rol tiene un ícono decorativo junto al texto', () => {
    for (const rol of ['piloto', 'director', 'admin'] as const) {
      for (const item of menuDelRol(rol)) expect(item.icono).toBeTypeOf('object')
    }
  })

  it('los enlaces conservan su nombre accesible y el ícono se oculta a los lectores de pantalla', async () => {
    controlSimulado.conSesion('piloto')
    const router = createMemoryRouter([{ path: '/', element: <Layout /> }])
    render(
      <Providers>
        <RouterProvider router={router} />
      </Providers>,
    )
    const menu = await screen.findByRole('navigation', { name: 'Menú principal' })
    for (const item of menuDelRol('piloto')) {
      const enlace = await within(menu).findByRole('link', { name: item.etiqueta })
      const icono = enlace.querySelector('svg')
      expect(icono).not.toBeNull()
      expect(icono).toHaveAttribute('aria-hidden', 'true')
      expect(enlace).toHaveTextContent(item.etiqueta)
    }
  })
})

describe('Layout', () => {
  it('para el admin muestra sus módulos con su ruta', async () => {
    controlSimulado.conSesion('admin')
    const router = createMemoryRouter([{ path: '/', element: <Layout /> }])
    render(
      <Providers>
        <RouterProvider router={router} />
      </Providers>,
    )

    const menu = await screen.findByRole('navigation', { name: 'Menú principal' })
    const opciones = menuDelRol('admin')
    await within(menu).findByRole('link', { name: opciones[0].etiqueta })
    for (const item of opciones) {
      expect(within(menu).getByRole('link', { name: item.etiqueta })).toHaveAttribute(
        'href',
        item.ruta,
      )
    }
  })
})

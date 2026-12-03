import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Layout } from './Layout'
import { MENU } from './navegacion'
import { Providers } from './Providers'
import { controlSimulado } from '@/test/supabaseSimulado'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

beforeEach(() => controlSimulado.reiniciar())

describe('Layout', () => {
  it('para el admin muestra los 6 módulos con su ruta', async () => {
    controlSimulado.conSesion('admin')
    const router = createMemoryRouter([{ path: '/', element: <Layout /> }])
    render(
      <Providers>
        <RouterProvider router={router} />
      </Providers>,
    )

    const menu = await screen.findByRole('navigation', { name: 'Menú principal' })
    await within(menu).findByRole('link', { name: MENU[0].etiqueta })
    for (const item of MENU) {
      expect(within(menu).getByRole('link', { name: item.etiqueta })).toHaveAttribute(
        'href',
        item.ruta,
      )
    }
  })
})

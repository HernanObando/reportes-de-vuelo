import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { Layout } from './Layout'
import { MENU } from './navegacion'

describe('Layout', () => {
  it('renderiza el menú lateral con los 6 módulos', () => {
    const router = createMemoryRouter([{ path: '/', element: <Layout /> }])
    render(<RouterProvider router={router} />)

    const menu = screen.getByRole('navigation', { name: 'Menú principal' })
    expect(menu).toBeInTheDocument()
    for (const item of MENU) {
      expect(screen.getByRole('link', { name: item.etiqueta })).toHaveAttribute('href', item.ruta)
    }
  })
})

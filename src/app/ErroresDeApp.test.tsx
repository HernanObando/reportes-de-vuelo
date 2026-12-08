import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { ErrorDeRuta, LimiteDeErrores } from './ErroresDeApp'

function PaginaRota(): never {
  throw new Error('fallo de prueba')
}

function abrir(ruta: string) {
  const router = createMemoryRouter(
    [{ path: '/rota', element: <PaginaRota />, errorElement: <ErrorDeRuta /> }],
    { initialEntries: [ruta] },
  )
  render(<RouterProvider router={router} />)
}

beforeEach(() => {
  // React y react-router escriben en consola los errores que estas pruebas provocan a propósito.
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

it('una página que falla muestra el mensaje en español con «Reintentar»', async () => {
  abrir('/rota')
  expect(await screen.findByRole('alert')).toHaveTextContent('Algo salió mal')
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled()
})

it('un fallo fuera de las rutas no deja la pantalla en blanco', () => {
  render(
    <LimiteDeErrores>
      <PaginaRota />
    </LimiteDeErrores>,
  )
  expect(screen.getByRole('alert')).toHaveTextContent('Algo salió mal')
})

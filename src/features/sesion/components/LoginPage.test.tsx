import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { ProveedorSesion } from '../hooks/ProveedorSesion'
import { LoginPage } from './LoginPage'
import { controlSimulado, supabaseSimulado, USUARIOS_PRUEBA } from '@/test/supabaseSimulado'

vi.mock('@/lib/supabase', async () => ({
  supabase: (await import('@/test/supabaseSimulado')).supabaseSimulado,
}))

function renderizarLogin() {
  const router = createMemoryRouter(
    [
      { path: '/login', element: <LoginPage /> },
      { path: '/', element: <h1>Inicio</h1> },
    ],
    { initialEntries: ['/login'] },
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ProveedorSesion>
        <RouterProvider router={router} />
      </ProveedorSesion>
    </QueryClientProvider>,
  )
  return router
}

async function enviar(correo: string, contrasena: string) {
  await screen.findByRole('heading', { name: 'Iniciar sesión' })
  fireEvent.change(screen.getByLabelText('Correo'), { target: { value: correo } })
  fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: contrasena } })
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
}

beforeEach(() => controlSimulado.reiniciar())

describe('LoginPage', () => {
  it('no ofrece registrarse ni recuperar contraseña', async () => {
    renderizarLogin()
    await screen.findByRole('heading', { name: 'Iniciar sesión' })
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByText(/regístrate|registrarse|olvidé/i)).not.toBeInTheDocument()
  })

  it('valida los campos antes de llamar a Supabase', async () => {
    renderizarLogin()
    await enviar('no-es-un-correo', '')
    expect(await screen.findByText('Escribe un correo válido.')).toBeInTheDocument()
    expect(screen.getByText('Escribe tu contraseña.')).toBeInTheDocument()
    expect(supabaseSimulado.auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('contraseña incorrecta: "Correo o contraseña incorrectos."', async () => {
    controlSimulado.registrar('piloto')
    renderizarLogin()
    await enviar(USUARIOS_PRUEBA.piloto.correo, 'clave-equivocada')
    expect(await screen.findByText('Correo o contraseña incorrectos.')).toBeInTheDocument()
    expect(supabaseSimulado.auth.signInWithPassword).toHaveBeenCalledWith({
      email: USUARIOS_PRUEBA.piloto.correo,
      password: 'clave-equivocada',
    })
  })

  it('correo inexistente: el mismo mensaje (no revela si el correo existe)', async () => {
    renderizarLogin()
    await enviar('no.existe@example.com', 'cualquier-clave')
    expect(await screen.findByText('Correo o contraseña incorrectos.')).toBeInTheDocument()
  })

  it('sin conexión: mensaje de conexión', async () => {
    controlSimulado.fallarInicioSesionSinConexion()
    renderizarLogin()
    await enviar(USUARIOS_PRUEBA.piloto.correo, 'clave-de-prueba')
    expect(
      await screen.findByText(
        'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.',
      ),
    ).toBeInTheDocument()
  })

  it('credenciales correctas: sale de /login', async () => {
    controlSimulado.registrar('piloto')
    const router = renderizarLogin()
    await enviar(USUARIOS_PRUEBA.piloto.correo, 'clave-de-prueba')
    expect(await screen.findByRole('heading', { name: 'Inicio' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })
})

import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Navigate, useLocation } from 'react-router-dom'
import { useIniciarSesion } from '../hooks/useIniciarSesion'
import { useSesion } from '../hooks/useSesion'
import type { ErrorInicioSesion } from '../types'

const esquema = z.object({
  correo: z.email('Escribe un correo válido.'),
  contrasena: z.string().min(1, 'Escribe tu contraseña.'),
})

type DatosInicioSesion = z.infer<typeof esquema>

// Mismo mensaje si el correo no existe o la contraseña es incorrecta.
const MENSAJE_ERROR: Record<ErrorInicioSesion, string> = {
  credenciales: 'Correo o contraseña incorrectos.',
  sin_conexion: 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.',
  desconocido: 'No se pudo iniciar sesión. Inténtalo de nuevo más tarde.',
}

function destinoTrasIniciarSesion(estado: unknown): string {
  const desde = (estado as { desde?: unknown } | null)?.desde
  return typeof desde === 'string' && desde.startsWith('/') && desde !== '/login' ? desde : '/'
}

export function LoginPage() {
  const { estado } = useSesion()
  const location = useLocation()
  const inicio = useIniciarSesion()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DatosInicioSesion>({ resolver: zodResolver(esquema) })

  if (estado === 'cargando') return <p className="cargando">Cargando…</p>
  if (estado !== 'sin_sesion') {
    return <Navigate to={destinoTrasIniciarSesion(location.state)} replace />
  }

  const enviar = handleSubmit((datos) => inicio.mutate(datos))
  const mensajeError =
    inicio.data && !inicio.data.ok
      ? MENSAJE_ERROR[inicio.data.error]
      : inicio.isError
        ? MENSAJE_ERROR.desconocido
        : null

  return (
    <main className="pantalla-acceso">
      <form
        className="tarjeta-acceso"
        onSubmit={enviar}
        noValidate
        aria-labelledby="titulo-inicio-sesion"
      >
        <p className="marca-acceso">Reportes de Vuelo</p>
        <h1 id="titulo-inicio-sesion">Iniciar sesión</h1>

        <label htmlFor="correo">Correo</label>
        <input
          id="correo"
          type="email"
          autoComplete="username"
          aria-invalid={errors.correo ? true : undefined}
          {...register('correo')}
        />
        {errors.correo && (
          <p className="error-campo" role="alert">
            {errors.correo.message}
          </p>
        )}

        <label htmlFor="contrasena">Contraseña</label>
        <input
          id="contrasena"
          type="password"
          autoComplete="current-password"
          aria-invalid={errors.contrasena ? true : undefined}
          {...register('contrasena')}
        />
        {errors.contrasena && (
          <p className="error-campo" role="alert">
            {errors.contrasena.message}
          </p>
        )}

        {mensajeError && (
          <p className="error-formulario" role="alert">
            {mensajeError}
          </p>
        )}

        <button type="submit" disabled={inicio.isPending}>
          {inicio.isPending ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  )
}

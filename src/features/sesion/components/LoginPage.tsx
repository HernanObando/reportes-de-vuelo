import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Navigate, useLocation } from 'react-router-dom'
import { Boton, Cargando, CampoTexto } from '@/shared/ui'
import { useIniciarSesion } from '../hooks/useIniciarSesion'
import { useSesion } from '../hooks/useSesion'
import type { ErrorInicioSesion } from '../types'
import estilos from './acceso.module.css'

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

  if (estado === 'cargando') return <Cargando />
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
    <main className={estilos.pantalla}>
      <form
        className={estilos.tarjeta}
        onSubmit={enviar}
        noValidate
        aria-labelledby="titulo-inicio-sesion"
      >
        <div className={estilos.marca}>
          <span className={estilos.logo} aria-hidden="true">
            ✈
          </span>
          <p>Reportes de Vuelo</p>
        </div>
        <h1 id="titulo-inicio-sesion">Iniciar sesión</h1>

        <CampoTexto
          id="correo"
          etiqueta="Correo"
          type="email"
          autoComplete="username"
          error={errors.correo?.message}
          {...register('correo')}
        />

        <CampoTexto
          id="contrasena"
          etiqueta="Contraseña"
          type="password"
          autoComplete="current-password"
          error={errors.contrasena?.message}
          {...register('contrasena')}
        />

        {mensajeError && (
          <p className={estilos.errorFormulario} role="alert">
            {mensajeError}
          </p>
        )}

        <Boton type="submit" cargando={inicio.isPending} textoCargando="Entrando…">
          Entrar
        </Boton>
      </form>
    </main>
  )
}

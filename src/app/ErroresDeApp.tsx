/**
 * "Error boundary" de la app (Fase 9.2): ningún fallo deja la pantalla en blanco ni con el mensaje
 * en inglés de la librería de rutas.
 * - `ErrorDeRuta`: `errorElement` de las rutas (falla una página, no se pudo descargar su código o
 *   la dirección no existe).
 * - `LimiteDeErrores`: envuelve toda la app, para fallos fuera de las rutas.
 */
import { Component, type ReactNode } from 'react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'
import { MensajeError } from '@/shared/ui'

function ErrorInesperado() {
  return (
    <MensajeError
      titulo="Algo salió mal"
      mensaje="La página tuvo un error. Pulsa «Reintentar» para cargarla de nuevo; si se repite, avisa al administrador."
      alReintentar={() => window.location.reload()}
    />
  )
}

export function ErrorDeRuta() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <>
        <MensajeError titulo="Página no encontrada" mensaje="La dirección no existe en la app." />
        <Link to="/">Ir al inicio</Link>
      </>
    )
  }
  return <ErrorInesperado />
}

export class LimiteDeErrores extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  render() {
    return this.state.fallo ? <ErrorInesperado /> : this.props.children
  }
}

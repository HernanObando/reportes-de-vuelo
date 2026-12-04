import { Outlet } from 'react-router-dom'
import { EncabezadoPagina } from '@/shared/ui'

/**
 * Dirección (director y admin). Contenedor de sus pantallas: por ahora el tablero de
 * operaciones de la tripulación (Fase 3.1); las demás secciones llegan en fases siguientes.
 */
export function DireccionPage() {
  return (
    <section>
      <EncabezadoPagina
        titulo="Dirección"
        subtitulo="Tablero de operaciones: tripulantes, certificados y vencimientos."
      />
      <Outlet />
    </section>
  )
}

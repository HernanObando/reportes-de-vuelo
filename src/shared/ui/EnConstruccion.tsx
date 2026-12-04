import { EncabezadoPagina } from './EncabezadoPagina'
import { EstadoVacio } from './Estados'

interface EnConstruccionProps {
  titulo: string
}

export function EnConstruccion({ titulo }: EnConstruccionProps) {
  return (
    <section>
      <EncabezadoPagina titulo={titulo} />
      <EstadoVacio titulo="En construcción">
        Este módulo se construye en una fase posterior.
      </EstadoVacio>
    </section>
  )
}

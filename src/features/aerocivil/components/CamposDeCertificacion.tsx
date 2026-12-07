import type { ReactNode } from 'react'
import { DESTINATARIO_DE_CERTIFICACION } from '@/domain/cartas'
import { CampoTexto } from '@/shared/ui'
import type { FormularioDeCertificacion } from '../hooks/useFormularioDeCertificacion'
import estilos from './aerocivil.module.css'
import { CampoDestinatario } from './CampoDestinatario'

/** Periodo (desde y hasta) y destinatario; `children` va antes de las fechas. */
export function CamposDeCertificacion({
  formulario,
  children,
}: {
  formulario: FormularioDeCertificacion
  children?: ReactNode
}) {
  return (
    <>
      <div className={estilos.formulario}>
        {children}
        <CampoTexto
          etiqueta="Desde"
          type="date"
          value={formulario.desde}
          onChange={(e) => formulario.setDesde(e.target.value)}
          error={formulario.errorPeriodo}
        />
        <CampoTexto
          etiqueta="Hasta"
          type="date"
          value={formulario.hasta}
          onChange={(e) => formulario.setHasta(e.target.value)}
        />
      </div>
      <CampoDestinatario
        valor={formulario.destinatario}
        alCambiar={formulario.setDestinatario}
        ayuda={`Un renglón por línea. Si se deja vacío: «${DESTINATARIO_DE_CERTIFICACION}».`}
      />
    </>
  )
}

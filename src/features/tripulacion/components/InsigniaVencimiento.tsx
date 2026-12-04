import { estadoDeVencimiento, type TipoCertificado } from '@/domain/vencimientos'
import { InsigniaAlerta } from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { TEXTO_MOTIVO_VENCIMIENTO } from '../types'

interface InsigniaVencimientoProps {
  /** Fecha de vencimiento "YYYY-MM-DD" (fechaDeVencimiento de src/domain). */
  vence: string
  hoy: string
  tipo: TipoCertificado
}

/**
 * Vencimiento con su color y texto, como `cwBadge` del prototipo: "Venc. 01/03/2027" en
 * verde, o "Venc. 01/03/2027 · vence en 1 mes o menos" / "· vencido" en ámbar o rojo.
 */
export function InsigniaVencimiento({ vence, hoy, tipo }: InsigniaVencimientoProps) {
  const { estado, motivo } = estadoDeVencimiento(vence, hoy, tipo)
  return (
    <InsigniaAlerta nivel={estado}>
      {`Venc. ${fechaParaMostrar(vence)}${motivo ? ` · ${TEXTO_MOTIVO_VENCIMIENTO[motivo]}` : ''}`}
    </InsigniaAlerta>
  )
}

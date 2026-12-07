/**
 * Periodo y destinatario de una certificación de horas: lo comparten la pantalla de la Dirección y
 * «Mis Datos» del tripulante. Propone el mes anterior y «A quien corresponda».
 */
import { useState } from 'react'
import { DESTINATARIO_DE_CERTIFICACION, errorDelPeriodo } from '@/domain/cartas'
import { finDelMes } from '@/domain/reportesAerocivil'
import { useHoy } from '@/shared/hooks/useHoy'

/** Mes anterior a hoy ("AAAA-MM"): el periodo que se propone. */
function mesAnterior(hoy: string): string {
  const anio = Number(hoy.slice(0, 4))
  const mes = Number(hoy.slice(5, 7))
  return mes === 1 ? `${anio - 1}-12` : `${anio}-${String(mes - 1).padStart(2, '0')}`
}

export function useFormularioDeCertificacion() {
  const propuesto = mesAnterior(useHoy())
  const [desde, setDesde] = useState(`${propuesto}-01`)
  const [hasta, setHasta] = useState(finDelMes(propuesto))
  const [destinatario, setDestinatario] = useState(DESTINATARIO_DE_CERTIFICACION)
  const [intentado, setIntentado] = useState(false)
  const problema = errorDelPeriodo({ desde, hasta })

  return {
    desde,
    setDesde,
    hasta,
    setHasta,
    destinatario,
    setDestinatario,
    intentado,
    /** Marca que se pulsó «Generar» (desde ahí se muestran los errores). */
    intentar: () => setIntentado(true),
    periodoValido: problema === null,
    errorPeriodo: intentado ? (problema ?? undefined) : undefined,
  }
}

export type FormularioDeCertificacion = ReturnType<typeof useFormularioDeCertificacion>

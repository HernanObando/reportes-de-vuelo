import { useMutation } from '@tanstack/react-query'
import {
  avisosDeProgramacion,
  horasPreviasSinVuelo,
  limitesAlcanzadosConVuelo,
  type AvisoProgramacion,
  type LimiteAlcanzado,
} from '@/domain/avisosVuelo'
import { consultarEstadosDelDia, consultarHorasPrevias } from '../services/vuelosService'
import type { EntradaAvisos } from '../types'

export interface ResultadoAvisos {
  /** Piloto o copiloto con LIBRE o VACACIONES programado ese día. */
  programacion: AvisoProgramacion[]
  /** Límites de horas que alguien alcanza o supera con este vuelo. */
  limites: LimiteAlcanzado[]
  /** Lo que no se pudo revisar (mensaje de cada consulta que falló). Los avisos no bloquean. */
  noRevisado: { que: 'programacion' | 'limites'; motivo: string }[]
}

function motivo(razon: unknown): string {
  return razon instanceof Error ? razon.message : 'Error desconocido.'
}

/**
 * Revisa los avisos antes de guardar (ADR-0006): programación LIBRE/VACACIONES y límites de
 * horas, con las funciones seguras de la base y las reglas de src/domain. Cada consulta es
 * independiente: si una falla, la otra se muestra y la que falló se informa en `noRevisado`.
 */
export function useRevisarAvisos() {
  return useMutation<ResultadoAvisos, Error, EntradaAvisos>({
    mutationFn: async ({ fecha, tiempoTotalMin, tripulantes, original }) => {
      const [estados, horas] = await Promise.allSettled([
        consultarEstadosDelDia(fecha, tripulantes),
        consultarHorasPrevias(fecha, tripulantes),
      ])
      const resultado: ResultadoAvisos = { programacion: [], limites: [], noRevisado: [] }
      if (estados.status === 'fulfilled') {
        resultado.programacion = avisosDeProgramacion(estados.value, tripulantes)
      } else {
        resultado.noRevisado.push({ que: 'programacion', motivo: motivo(estados.reason) })
      }
      if (horas.status === 'fulfilled') {
        resultado.limites = limitesAlcanzadosConVuelo({
          fecha,
          tiempoTotalMin,
          tripulantes,
          horasPrevias: original ? horasPreviasSinVuelo(horas.value, original) : horas.value,
        })
      } else {
        resultado.noRevisado.push({ que: 'limites', motivo: motivo(horas.reason) })
      }
      return resultado
    },
  })
}

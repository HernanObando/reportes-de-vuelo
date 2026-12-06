/**
 * Controlador de Aerocivil → Estadísticas (Fase 8.1, ADR-0013): lee los datos del mes y arma
 * indicadores, tablas, «Detalle · mes», combustible tanqueado y comparación de 12 meses con las
 * reglas de src/domain (cartas.ts, estadisticas.ts, combustible.ts).
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { estadisticaDelMes, type EstadisticaDelMes } from '@/domain/cartas'
import { tanqueadoDelMes, type TanqueadoDelMes } from '@/domain/combustible'
import {
  comparacionDeMeses,
  detalleDelMes,
  type FilaDeDetalle,
  type MesComparado,
} from '@/domain/estadisticas'
import { consultarEstadisticas } from '../services/estadisticasService'
import type { DatosDeEstadisticas } from '../types'

export interface ResumenDelMes {
  estadistica: EstadisticaDelMes
  tanqueado: TanqueadoDelMes
  detalle: FilaDeDetalle[]
  comparacion: MesComparado[]
}

function resumir(datos: DatosDeEstadisticas, anioMes: string): ResumenDelMes {
  const nombres = {
    aeronaves: new Map(datos.aeronaves.map((a) => [a.id, a.matricula])),
    tripulantes: new Map(datos.tripulantes.map((t) => [t.id, t.nombre])),
  }
  return {
    estadistica: estadisticaDelMes(datos.vuelos, anioMes, nombres),
    tanqueado: tanqueadoDelMes(
      datos.aeronaves.map((a) => ({ id: a.id, matricula: a.matricula, modelo: a.modelo })),
      datos.vuelos,
      anioMes,
    ),
    detalle: detalleDelMes(datos.tripulantes, datos.vuelos, datos.importadas, anioMes),
    comparacion: comparacionDeMeses(datos.vuelos, anioMes),
  }
}

/** Estadísticas del mes "AAAA-MM". */
export function useEstadisticas(anioMes: string, habilitado = true) {
  const consulta = useQuery({
    queryKey: ['reportes', 'estadisticas', anioMes],
    queryFn: () => consultarEstadisticas(anioMes),
    enabled: habilitado,
  })
  const resumen = useMemo(
    () => (habilitado && consulta.data ? resumir(consulta.data, anioMes) : null),
    [consulta.data, anioMes, habilitado],
  )
  return { consulta, resumen }
}

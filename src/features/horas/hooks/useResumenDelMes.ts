import { useMemo } from 'react'
import { situacionDeMantenimiento } from '@/domain/mantenimiento'
import {
  aeronavesPorServicio,
  corteDelMes,
  totalesDelMes,
  tripulantesEnAlerta,
} from '@/domain/resumenOperaciones'
import { vuelosParaFatiga } from '@/domain/vuelosExternos'
import { useAeronaves } from '@/features/mantenimiento'
import { useDatosDeHoras } from './useDatosDeHoras'
import { useTripulantesDeHoras } from './useTripulantesDeHoras'

/**
 * Indicadores de un mes ("AAAA-MM", o null si no es válido): vuelos y tiempos, tripulantes en
 * ámbar o rojo en el mes y aeronaves activas con el servicio próximo o vencido (estado actual).
 * Vuelos externos (Fase 9.3b, decisión de Darío, 14-dic-2026): no entran en los vuelos y tiempos
 * del mes (solo compañía), pero sí en los tripulantes en alerta, como en Control de horas.
 */
export function useResumenDelMes(anioMes: string | null, hoy: string) {
  const corte = anioMes ? corteDelMes(anioMes, hoy) : null
  const tripulantes = useTripulantesDeHoras()
  const datos = useDatosDeHoras(corte)
  const aeronaves = useAeronaves()

  const resumen = useMemo(() => {
    if (!anioMes || !datos.data || !tripulantes.lista || !aeronaves.data) return null
    return {
      ...totalesDelMes(datos.data.vuelos, anioMes),
      tripulantes: tripulantesEnAlerta(
        tripulantes.lista.map((t) => t.id),
        vuelosParaFatiga(datos.data.vuelos, datos.data.externos),
        datos.data.importadas,
        anioMes,
        hoy,
      ),
      aeronaves: aeronavesPorServicio(
        aeronaves.data
          .filter((a) => a.activa)
          .map((a) => situacionDeMantenimiento(a, a.minutosVuelo).estado),
      ),
    }
  }, [anioMes, hoy, datos.data, tripulantes.lista, aeronaves.data])

  return {
    resumen,
    corte,
    error: tripulantes.error ?? datos.error ?? aeronaves.error,
    reintentar: () => {
      void tripulantes.refetch()
      void datos.refetch()
      void aeronaves.refetch()
    },
  }
}

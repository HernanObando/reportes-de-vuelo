import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { diasDelMes } from '@/domain/horas'
import {
  alternarEstado,
  proponerProgramacion,
  type DiaProgramacion,
  type EstadoProgramacion,
} from '@/domain/programacion'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { guardarLote, leerFilasDelMes, restablecerCumplida } from '../services/programacionService'
import {
  RETRASO_GUARDADO_MS,
  type CambioDeDia,
  type DatosProgramacionMes,
  type EstadoGuardado,
  type Hoja,
  type TripulanteDeProgramacion,
} from '../types'
import { armarLote, claveDeDia, fechaDelDia, valorGuardado } from './armarMes'
import { CLAVES } from './claves'

const SIN_PENDIENTES: ReadonlyMap<string, CambioDeDia> = new Map()

/**
 * Editor de la programación de un mes con guardado por lote (ADR-0009). Cada toque cambia
 * la pantalla al instante y queda pendiente; RETRASO_GUARDADO_MS después del último toque se
 * guarda todo junto (pocas consultas por lote, no una por clic). También se guarda al cambiar
 * de mes o de pestaña, antes de la propuesta automática y al salir de la pantalla. Si la base
 * rechaza el lote, se descartan esos cambios, se vuelve a lo guardado y se muestra el error.
 */
export function useEditorDeProgramacion(anioMes: string) {
  const queryClient = useQueryClient()
  const [pendientes, setPendientes] = useState(SIN_PENDIENTES)
  const [estado, setEstado] = useState<EstadoGuardado>('al_dia')
  const [mensajeError, setMensajeError] = useState<string | null>(null)
  // Copias para los callbacks (se escriben solo en eventos, nunca al renderizar).
  const pendientesRef = useRef(SIN_PENDIENTES)
  const mesDePendientes = useRef(anioMes)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ultimoGuardado = useRef<Promise<void>>(Promise.resolve())

  const fijarPendientes = useCallback((siguientes: ReadonlyMap<string, CambioDeDia>) => {
    pendientesRef.current = siguientes
    setPendientes(siguientes)
  }, [])

  const filasGuardadas = useCallback(
    (mes: string) => queryClient.getQueryData<DatosProgramacionMes>(CLAVES.mes(mes))?.filas ?? [],
    [queryClient],
  )

  /** Quita de los pendientes los que se enviaron y no cambiaron mientras tanto. */
  const quitarEnviados = useCallback(
    (enviados: ReadonlyMap<string, CambioDeDia>) => {
      const resto = new Map(pendientesRef.current)
      for (const [clave, cambio] of enviados) if (resto.get(clave) === cambio) resto.delete(clave)
      fijarPendientes(resto)
      return resto
    },
    [fijarPendientes],
  )

  const guardarAhora = useCallback((): Promise<void> => {
    if (temporizador.current) {
      clearTimeout(temporizador.current)
      temporizador.current = null
    }
    // Un lote a la vez: el siguiente espera al anterior.
    const anterior = ultimoGuardado.current
    const actual = anterior.then(async () => {
      const enviados = pendientesRef.current
      if (enviados.size === 0) return
      const mes = mesDePendientes.current
      setEstado('guardando')
      try {
        await guardarLote(armarLote(filasGuardadas(mes), enviados))
        await queryClient.invalidateQueries({ queryKey: CLAVES.mes(mes) })
        const resto = quitarEnviados(enviados)
        setMensajeError(null)
        setEstado(resto.size > 0 ? 'pendiente' : 'al_dia')
      } catch (error) {
        quitarEnviados(enviados)
        await queryClient.invalidateQueries({ queryKey: CLAVES.mes(mes) })
        setMensajeError(mensajeDeError(error))
        setEstado('error')
      }
    })
    ultimoGuardado.current = actual
    return actual
  }, [filasGuardadas, queryClient, quitarEnviados])

  /**
   * Toca un día: pone el estado del pincel o, si ya lo tenía, lo deja vacío. `actual` es el
   * valor de la hoja (programada: el estado programado; cumplida: el ajuste, no lo calculado).
   */
  const pintar = useCallback(
    (
      hoja: Hoja,
      tripulanteId: string,
      dia: number,
      pincel: EstadoProgramacion,
      actual: DiaProgramacion,
    ) => {
      const fecha = fechaDelDia(anioMes, dia)
      const nuevo = alternarEstado(actual, pincel)
      const clave = claveDeDia(hoja, tripulanteId, fecha)
      const guardado = valorGuardado(
        filasGuardadas(anioMes).find((f) => f.tripulanteId === tripulanteId && f.fecha === fecha),
        hoja,
      )
      const siguientes = new Map(pendientesRef.current)
      if (nuevo === guardado) siguientes.delete(clave)
      else siguientes.set(clave, { hoja, tripulanteId, fecha, estado: nuevo })
      mesDePendientes.current = anioMes
      fijarPendientes(siguientes)
      setEstado(siguientes.size > 0 ? 'pendiente' : 'al_dia')
      if (temporizador.current) clearTimeout(temporizador.current)
      temporizador.current =
        siguientes.size > 0 ? setTimeout(() => void guardarAhora(), RETRASO_GUARDADO_MS) : null
    },
    [anioMes, filasGuardadas, fijarPendientes, guardarAhora],
  )

  // Al salir de la pantalla se guarda lo pendiente.
  useEffect(() => () => void guardarAhora(), [guardarAhora])

  // Avisa al cerrar o recargar la pestaña del navegador con cambios sin guardar.
  const hayCambiosSinGuardar = pendientes.size > 0 || estado === 'guardando'
  useEffect(() => {
    if (!hayCambiosSinGuardar) return
    const avisar = (evento: BeforeUnloadEvent) => evento.preventDefault()
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [hayCambiosSinGuardar])

  return { pendientes, estado, mensajeError, pintar, guardarAhora }
}

/**
 * Propuesta automática del mes (`autoProg`): reemplaza la programada de todos, conserva las
 * VACACIONES y devuelve los tripulantes que no pueden cumplir por sus vacaciones.
 */
export function useGenerarPropuesta(anioMes: string, guardarAhora: () => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (tripulantes: readonly TripulanteDeProgramacion[]) => {
      await guardarAhora()
      const filas = await leerFilasDelMes(anioMes)
      const n = diasDelMes(anioMes)
      const fechas = Array.from({ length: n }, (_, i) => fechaDelDia(anioMes, i + 1))
      const { propuestas, pilotosSinCumplir } = proponerProgramacion(
        tripulantes.map((t) => ({
          id: t.id,
          programadaActual: fechas.map(
            (f) =>
              filas.find((x) => x.tripulanteId === t.id && x.fecha === f)?.estadoProgramado ?? null,
          ),
        })),
        n,
      )
      await guardarLote({
        programada: propuestas.flatMap((p) =>
          p.dias.map((estado, i) => ({ tripulanteId: p.id, fecha: fechas[i], estado })),
        ),
        cumplida: [],
        borrar: [],
      })
      return tripulantes.filter((t) => pilotosSinCumplir.includes(t.id)).map((t) => t.nombre)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVES.mes(anioMes) }),
  })
}

/** Restablece la cumplida del mes (`resetC`): quita todos los ajustes del director. */
export function useRestablecerCumplida(anioMes: string, guardarAhora: () => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (tripulanteIds: readonly string[]) => {
      await guardarAhora()
      await restablecerCumplida(anioMes, tripulanteIds)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CLAVES.mes(anioMes) }),
  })
}

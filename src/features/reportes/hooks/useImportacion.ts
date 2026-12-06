/**
 * Controlador de Aerocivil → Importar Excel (Fase 8.2, ADR-0014): el flujo de tres pasos
 * (subir y detectar → vista previa → confirmar y cargar), las decisiones del usuario y el
 * registro de importaciones con su «deshacer». La vista previa se calcula en el navegador con
 * las reglas de `src/domain/importacion.ts`; nada se escribe hasta confirmar.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import {
  analizarImportacion,
  decisionesSugeridas,
  type DecisionDeTripulante,
  type DecisionesDeImportacion,
  type VistaPrevia,
} from '@/domain/importacion'
import {
  consultarCatalogos,
  deshacerImportacion,
  importarLibro,
  leerArchivoDeExcel,
  listarImportaciones,
} from '../services/importacionService'
import type { DatosDeLectura } from '../types'

const CLAVE = ['reportes', 'importaciones'] as const

const SIN_DECISIONES: DecisionesDeImportacion = { tripulantes: {}, sobrescribirProgramacion: false }

/** Registro de importaciones (director y admin). */
export function useImportaciones() {
  return useQuery({ queryKey: CLAVE, queryFn: listarImportaciones })
}

/** Deshace una importación y refresca todo lo que ella pudo cambiar. */
export function useDeshacerImportacion() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deshacerImportacion(id),
    onSettled: () => cliente.invalidateQueries(),
  })
}

/** Resultado de una carga ya hecha, para mostrarlo en el paso 3. */
export interface ResultadoDeCarga {
  id: string
  archivo: string
  filasCargadas: number
  tripulantesNuevos: number
}

/** El flujo completo de importación de un archivo. */
export function useImportacion() {
  const cliente = useQueryClient()
  const [datos, setDatos] = useState<DatosDeLectura | null>(null)
  const [decisiones, setDecisiones] = useState<DecisionesDeImportacion>(SIN_DECISIONES)
  const [resultado, setResultado] = useState<ResultadoDeCarga | null>(null)

  const leer = useMutation({
    mutationFn: async (archivo: File): Promise<DatosDeLectura> => {
      const leido = await leerArchivoDeExcel(archivo)
      return {
        archivo: leido,
        catalogos: leido.tipo === null ? null : await consultarCatalogos(leido),
      }
    },
  })

  const cargar = useMutation({
    mutationFn: (vista: VistaPrevia) => importarLibro(vista.carga),
    // Lo importado puede cambiar vuelos, horas, programación y tripulantes: se refresca todo.
    onSettled: () => cliente.invalidateQueries(),
  })

  const vista = useMemo<VistaPrevia | null>(() => {
    if (datos === null || datos.catalogos === null || datos.archivo.tipo === null) return null
    return analizarImportacion(
      { ...datos.archivo, tipo: datos.archivo.tipo },
      datos.catalogos,
      decisiones,
    )
  }, [datos, decisiones])

  /** Paso 1: lee el archivo y compara con la base. Arranca con los parecidos únicos asociados. */
  function elegirArchivo(archivo: File) {
    setResultado(null)
    leer.mutate(archivo, {
      onSuccess: (lectura) => {
        const inicial =
          lectura.catalogos === null || lectura.archivo.tipo === null
            ? SIN_DECISIONES
            : {
                ...SIN_DECISIONES,
                tripulantes: decisionesSugeridas(
                  analizarImportacion(
                    { ...lectura.archivo, tipo: lectura.archivo.tipo },
                    lectura.catalogos,
                    SIN_DECISIONES,
                  ),
                ),
              }
        setDecisiones(inicial)
        setDatos(lectura)
      },
    })
  }

  function decidir(clave: string, decision: DecisionDeTripulante | null) {
    setDecisiones((previas) => {
      const resto = Object.fromEntries(
        Object.entries(previas.tripulantes).filter(([otra]) => otra !== clave),
      )
      return {
        ...previas,
        tripulantes: decision === null ? resto : { ...resto, [clave]: decision },
      }
    })
  }

  function sobrescribirProgramacion(valor: boolean) {
    setDecisiones((previas) => ({ ...previas, sobrescribirProgramacion: valor }))
  }

  /** Paso 3: confirma y carga (una sola transacción en la base). */
  function confirmar() {
    if (vista === null) return
    const filasCargadas =
      vista.carga.vuelos.length + vista.carga.horas.length + vista.carga.programacion.length
    cargar.mutate(vista, {
      onSuccess: (id) => {
        setResultado({
          id,
          archivo: vista.archivo,
          filasCargadas,
          tripulantesNuevos: vista.carga.tripulantes_nuevos.length,
        })
        setDatos(null)
      },
    })
  }

  /** Descarta el archivo y vuelve al paso 1. */
  function empezarDeNuevo() {
    setDatos(null)
    setResultado(null)
    setDecisiones(SIN_DECISIONES)
    leer.reset()
    cargar.reset()
  }

  return {
    paso: resultado !== null ? 3 : datos !== null ? 2 : 1,
    datos,
    vista,
    decisiones,
    resultado,
    leer,
    cargar,
    elegirArchivo,
    decidir,
    sobrescribirProgramacion,
    confirmar,
    empezarDeNuevo,
  }
}

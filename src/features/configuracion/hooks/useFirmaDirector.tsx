/**
 * Controlador del nombre y la firma del Director de operaciones (Fase 9.3c, ADR-0022). Subir,
 * reemplazar y eliminar la firma, y firmar un documento, piden antes la contraseña
 * (DialogoContrasena del módulo sesion): la base lo exige.
 */
import { useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { DialogoContrasena, useSesion } from '@/features/sesion'
import { Casilla } from '@/shared/ui'
import {
  descargarFirma,
  eliminarFirma,
  guardarNombreDelDirector,
  prepararImagenDeFirma,
  subirFirma,
  type FirmaDescargada,
} from '../services/firmaService'
import { CLAVE_CONFIGURACION } from './claves'
import { useCompania } from './useCompania'

function useInvalidarConfiguracion() {
  const cliente = useQueryClient()
  return () => cliente.invalidateQueries({ queryKey: CLAVE_CONFIGURACION })
}

/**
 * Prepara la imagen elegida (fondo transparente, sin márgenes, PNG) para la vista previa. No
 * guarda nada.
 */
export function usePrepararFirma() {
  return useMutation({ mutationFn: (archivo: Blob) => prepararImagenDeFirma(archivo) })
}

export function useGuardarNombreDelDirector() {
  const invalidar = useInvalidarConfiguracion()
  return useMutation({
    mutationFn: ({ companiaId, nombre }: { companiaId: string; nombre: string }) =>
      guardarNombreDelDirector(companiaId, nombre),
    onSuccess: invalidar,
  })
}

/** Sube (o reemplaza) la firma ya procesada. Llamar después de confirmar la contraseña. */
export function useSubirFirma() {
  const invalidar = useInvalidarConfiguracion()
  return useMutation({
    mutationFn: ({
      companiaId,
      anterior,
      png,
    }: {
      companiaId: string
      anterior: string | null
      png: Blob
    }) => subirFirma(companiaId, anterior, png),
    onSettled: invalidar,
  })
}

/** Quita la firma. Llamar después de confirmar la contraseña. */
export function useEliminarFirma() {
  const invalidar = useInvalidarConfiguracion()
  return useMutation({
    mutationFn: ({ companiaId, ruta }: { companiaId: string; ruta: string }) =>
      eliminarFirma(companiaId, ruta),
    onSettled: invalidar,
  })
}

/**
 * Estado de la firma para la casilla «Incluir mi firma»: `visible` solo para el Director de
 * operaciones (el admin genera los documentos sin firma y no ve la casilla) y `hayFirma` si ya
 * subió su firma.
 */
export function useEstadoDeLaFirma(): { visible: boolean; hayFirma: boolean; nombre: string } {
  const { perfil } = useSesion()
  const esDirector = perfil?.rol === 'director'
  const compania = useCompania()
  return {
    visible: esDirector,
    hayFirma: esDirector && Boolean(compania.data?.firmaRuta),
    nombre: compania.data?.directorOperaciones ?? '',
  }
}

/**
 * Firmar un documento: `pedir(accion, titulo)` abre el diálogo de la contraseña; si es correcta,
 * descarga la firma y llama a `accion` con ella. Poner `dialogo` en la página.
 */
export function useFirmarConContrasena(): {
  pedir: (accion: (firma: FirmaDescargada) => Promise<void>, titulo?: string) => void
  dialogo: ReactNode
} {
  const [pedido, setPedido] = useState<{
    accion: (firma: FirmaDescargada) => Promise<void>
    titulo: string
  } | null>(null)
  const dialogo = (
    <DialogoContrasena
      abierto={pedido !== null}
      titulo={pedido?.titulo ?? 'Firmar el documento'}
      textoConfirmar="Firmar"
      alConfirmar={async () => {
        if (pedido) await pedido.accion(await descargarFirma())
      }}
      alCerrar={() => setPedido(null)}
    >
      <p>
        Para poner tu firma, escribe otra vez tu contraseña. Si no es correcta, el documento no se
        firma.
      </p>
    </DialogoContrasena>
  )
  return {
    pedir: (accion, titulo = 'Firmar el documento') => setPedido({ accion, titulo }),
    dialogo,
  }
}

/**
 * Casilla «Incluir mi firma» de cada documento con firma (Fase 9.3c). Solo la ve el Director de
 * operaciones; sin firma cargada sale deshabilitada con «Sube tu firma en Configuración».
 * `incluir` es true solo si el director la marcó y tiene firma.
 */
export function useIncluirFirma(): { incluir: boolean; casilla: ReactNode } {
  const estado = useEstadoDeLaFirma()
  const [marcada, setMarcada] = useState(false)
  const casilla = estado.visible ? (
    <Casilla
      etiqueta="Incluir mi firma"
      checked={marcada && estado.hayFirma}
      disabled={!estado.hayFirma}
      onChange={(e) => setMarcada(e.target.checked)}
      ayuda={estado.hayFirma ? undefined : 'Sube tu firma en Configuración'}
    />
  ) : null
  return { incluir: estado.visible && estado.hayFirma && marcada, casilla }
}

import { useState } from 'react'
import { fechaEnBogota } from '@/domain/tiempos'
import {
  mesEnLetras,
  primerDiaDelMesSiguiente,
  textoDeAlerta,
  textoDeConfirmacion,
} from '@/domain/retencion'
import { useSesion } from '@/features/sesion'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { useHoy } from '@/shared/hooks/useHoy'
import { Boton, DialogoConfirmacion, MensajeError, Tarjeta } from '@/shared/ui'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  useArchivarMes,
  useDescargarCopia,
  useMantenerPorAhora,
  useRetencion,
} from '../hooks/useRetencion'
import type { MesParaArchivar, PaqueteSinAplicar } from '../types'
import estilos from './reportes.module.css'

const TITULO = 'Documentos para archivar'

/** «Copia descargada el 10/12/2026 (documentos-2020-03.zip).» o «… por <nombre> el …». */
function textoDeLaCopia(paquete: PaqueteSinAplicar): string {
  const fecha = fechaParaMostrar(fechaEnBogota(new Date(paquete.creadoEn)))
  if (paquete.propio) return `Copia descargada el ${fecha} (${paquete.nombreArchivo}).`
  return `Copia descargada por ${paquete.descargadoPor ?? 'otra persona'} el ${fecha}.`
}

function ayudaDeEliminar(paquete: PaqueteSinAplicar | null): string | undefined {
  if (!paquete) return 'Primero descarga la copia de este mes.'
  if (!paquete.propio)
    return 'Solo quien descargó la copia puede eliminar los documentos de la app.'
  return undefined
}

/**
 * Alerta de retención de documentos (Fase 9.2d, ADR-0018), en el tablero y en Documentos. La ven
 * el director de operaciones (responsable de conservar los registros) y el admin; el piloto no. Por
 * cada mes cuyos documentos cumplieron 12 meses: «Descargar copia», «Eliminar de la app» (solo para
 * quien descargó la copia y mientras no se haya aplicado) y «Mantener por ahora». Sin meses
 * pendientes no muestra nada.
 */
export function AlertasDeRetencion() {
  const { perfil, usuario } = useSesion()
  const puedeArchivar = perfil?.rol === 'director' || perfil?.rol === 'admin'
  const hoy = useHoy()
  const consulta = useRetencion(hoy, usuario?.id ?? null, puedeArchivar)
  const descargar = useDescargarCopia()
  const archivar = useArchivarMes()
  const mantener = useMantenerPorAhora()
  const { avisar } = useAvisos()
  const [porEliminar, setPorEliminar] = useState<MesParaArchivar | null>(null)

  if (!puedeArchivar) return null
  if (consulta.isError) {
    return (
      <Tarjeta titulo={TITULO}>
        <MensajeError
          mensaje={mensajeDeError(consulta.error)}
          alReintentar={() => void consulta.refetch()}
        />
      </Tarjeta>
    )
  }
  const meses = consulta.data ?? []
  if (meses.length === 0) return null

  const ocupado = descargar.isPending || archivar.isPending || mantener.isPending

  async function bajarCopia(mes: MesParaArchivar) {
    try {
      const copia = await descargar.mutateAsync(mes)
      avisar(
        'exito',
        `Copia descargada: ${copia.nombreArchivo}. Guárdala en un lugar seguro antes de eliminar los documentos de la app.`,
      )
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  async function eliminar() {
    const mes = porEliminar
    if (!mes?.paquete) return
    try {
      const { eliminados, archivosSinBorrar } = await archivar.mutateAsync(mes.paquete.id)
      avisar(
        'exito',
        `Se eliminaron ${eliminados} documento(s) de ${mesEnLetras(mes.mes)} de la app.`,
      )
      if (archivosSinBorrar > 0) {
        avisar(
          'error',
          `${archivosSinBorrar} archivo(s) no se pudieron borrar del servidor. Quedan sin uso y se pueden quitar en Dirección → Limpieza.`,
        )
      }
    } catch (error) {
      avisar('error', mensajeDeError(error))
    } finally {
      setPorEliminar(null)
    }
  }

  async function posponer(mes: string) {
    try {
      await mantener.mutateAsync({ mes, hoy })
      avisar(
        'exito',
        `La alerta de ${mesEnLetras(mes)} volverá a aparecer el ${fechaParaMostrar(primerDiaDelMesSiguiente(hoy))}.`,
      )
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  return (
    <Tarjeta titulo={TITULO}>
      <p className={estilos.nota}>
        Los documentos se conservan en la app 12 meses. Descarga la copia de cada mes, guárdala y
        luego elimínalos de la app.
      </p>
      <ul className={estilos.retencion} aria-label={TITULO}>
        {meses.map((m) => (
          <li key={m.mes} className={estilos.mesRetencion}>
            <p>{textoDeAlerta(m.mes, m.documentos.length, m.bytes)}</p>
            {m.paquete && <p>{textoDeLaCopia(m.paquete)}</p>}
            <div className={estilos.acciones}>
              <Boton
                variante="secundario"
                tamano="pequeno"
                disabled={ocupado}
                cargando={descargar.isPending && descargar.variables?.mes === m.mes}
                textoCargando="Armando copia…"
                onClick={() => void bajarCopia(m)}
              >
                Descargar copia
              </Boton>
              <Boton
                variante="peligro"
                tamano="pequeno"
                disabled={ocupado || !m.paquete?.propio}
                title={ayudaDeEliminar(m.paquete)}
                onClick={() => setPorEliminar(m)}
              >
                Eliminar de la app
              </Boton>
              <Boton
                variante="secundario"
                tamano="pequeno"
                disabled={ocupado}
                onClick={() => void posponer(m.mes)}
              >
                Mantener por ahora
              </Boton>
            </div>
          </li>
        ))}
      </ul>

      <DialogoConfirmacion
        abierto={porEliminar !== null}
        titulo="Eliminar documentos de la app"
        textoConfirmar="Eliminar de la app"
        peligroso
        procesando={archivar.isPending}
        alConfirmar={() => void eliminar()}
        alCancelar={() => setPorEliminar(null)}
      >
        <p>{textoDeConfirmacion(porEliminar?.paquete?.documentos ?? 0)}</p>
      </DialogoConfirmacion>
    </Tarjeta>
  )
}

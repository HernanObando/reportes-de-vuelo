import { useState, type ChangeEvent } from 'react'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { ACEPTA_ARCHIVOS, AYUDA_ARCHIVOS } from '@/shared/utils/archivos'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { Boton, CampoTexto, DialogoConfirmacion, DocumentosArchivados } from '@/shared/ui'
import {
  useEliminarAdjunto,
  useSubirAdjunto,
  useUrlDeAdjunto,
} from '../hooks/useMutacionesTripulacion'
import type { Adjunto, Certificado } from '../types'
import { avisoArchivosSinBorrar, tamanoLegible } from './formato'
import estilos from './tripulacion.module.css'

interface ListaAdjuntosProps {
  certificado: Pick<Certificado, 'id' | 'adjuntos' | 'archivados'>
  /** Nombre del ítem para las etiquetas accesibles (varios ítems en la misma página). */
  nombreItem: string
  editable: boolean
}

/** Soportes (PDF, JPG o PNG) de un certificado: ver, descargar, quitar y adjuntar. */
export function ListaAdjuntos({ certificado, nombreItem, editable }: ListaAdjuntosProps) {
  const { avisar } = useAvisos()
  const url = useUrlDeAdjunto()
  const subir = useSubirAdjunto()
  const quitar = useEliminarAdjunto()
  const [porQuitar, setPorQuitar] = useState<Adjunto | null>(null)

  async function ver(adjunto: Adjunto) {
    // La ventana se abre antes de pedir la URL para que el navegador no la bloquee.
    const ventana = window.open('', '_blank')
    if (ventana) ventana.opener = null
    try {
      const enlace = await url.mutateAsync({ ruta: adjunto.ruta })
      if (ventana) ventana.location.href = enlace
      else window.location.assign(enlace)
    } catch (error) {
      ventana?.close()
      avisar('error', mensajeDeError(error))
    }
  }

  async function descargar(adjunto: Adjunto) {
    try {
      const enlace = await url.mutateAsync({
        ruta: adjunto.ruta,
        nombreDescarga: adjunto.nombreArchivo,
      })
      // Storage responde con "Content-Disposition: attachment": se descarga sin salir.
      window.location.assign(enlace)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  async function adjuntar(evento: ChangeEvent<HTMLInputElement>) {
    const archivos = [...(evento.target.files ?? [])]
    evento.target.value = ''
    for (const archivo of archivos) {
      try {
        await subir.mutateAsync({ certificadoId: certificado.id, archivo })
        avisar('exito', `Se adjuntó «${archivo.name}».`)
      } catch (error) {
        avisar('error', `«${archivo.name}»: ${mensajeDeError(error)}`)
      }
    }
  }

  async function confirmarQuitar() {
    if (!porQuitar) return
    try {
      const resultado = await quitar.mutateAsync(porQuitar)
      avisar('exito', `Se quitó «${porQuitar.nombreArchivo}».`)
      const aviso = avisoArchivosSinBorrar(resultado)
      if (aviso) avisar('info', aviso)
      setPorQuitar(null)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  return (
    <div className={estilos.adjuntos}>
      {certificado.adjuntos.length === 0 ? (
        certificado.archivados.length === 0 && (
          <p className={estilos.vacio}>Sin soportes adjuntos.</p>
        )
      ) : (
        <ul className={estilos.listaAdjuntos} aria-label={`Soportes de ${nombreItem}`}>
          {certificado.adjuntos.map((a) => (
            <li key={a.id} className={estilos.adjunto}>
              <span aria-hidden="true">📎</span>
              <span className={estilos.nombreArchivo}>{a.nombreArchivo}</span>
              {a.tamanoBytes !== null && (
                <span className={estilos.tamanoArchivo}>({tamanoLegible(a.tamanoBytes)})</span>
              )}
              <Boton
                variante="texto"
                tamano="pequeno"
                aria-label={`Ver ${a.nombreArchivo}`}
                onClick={() => void ver(a)}
              >
                Ver
              </Boton>
              <Boton
                variante="texto"
                tamano="pequeno"
                aria-label={`Descargar ${a.nombreArchivo}`}
                onClick={() => void descargar(a)}
              >
                Descargar
              </Boton>
              {editable && (
                <Boton
                  variante="texto"
                  tamano="pequeno"
                  aria-label={`Quitar ${a.nombreArchivo}`}
                  onClick={() => setPorQuitar(a)}
                >
                  Quitar
                </Boton>
              )}
            </li>
          ))}
        </ul>
      )}
      <DocumentosArchivados
        archivados={certificado.archivados}
        etiqueta={`Soportes archivados de ${nombreItem}`}
      />
      {editable && (
        <CampoTexto
          className={estilos.subirArchivo}
          etiqueta="Adjuntar soporte"
          aria-label={`Adjuntar soporte: ${nombreItem}`}
          type="file"
          accept={ACEPTA_ARCHIVOS}
          multiple
          disabled={subir.isPending}
          ayuda={subir.isPending ? 'Subiendo archivo…' : AYUDA_ARCHIVOS}
          onChange={(evento) => void adjuntar(evento)}
        />
      )}
      <DialogoConfirmacion
        abierto={porQuitar !== null}
        titulo="Quitar archivo"
        textoConfirmar="Quitar"
        peligroso
        procesando={quitar.isPending}
        alConfirmar={() => void confirmarQuitar()}
        alCancelar={() => setPorQuitar(null)}
      >
        {`¿Quitar «${porQuitar?.nombreArchivo ?? ''}»? El archivo se borra y no se puede recuperar.`}
      </DialogoConfirmacion>
    </div>
  )
}

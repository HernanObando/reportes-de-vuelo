import { useState } from 'react'
import { bytesDeObjetos, claveDeObjeto, tamanoLegible } from '@/domain/respaldos'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  Boton,
  Casilla,
  Cargando,
  DialogoConfirmacion,
  EstadoVacio,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { useBorrarHuerfanos, useHuerfanos } from '../hooks/useLimpieza'
import { momentoParaMostrar } from './formato'
import estilos from './reportes.module.css'

/**
 * Dirección → Limpieza (Fase 8.1, SOLO admin): archivos de Storage que ninguna fila referencia
 * (adjuntos, documentos, archivos de reportes mensuales y respaldos), con tamaño y fecha. Se
 * borran solo los marcados y después de confirmar; un archivo con fila nunca se borra.
 */
export function LimpiezaPage() {
  const huerfanos = useHuerfanos()
  const borrar = useBorrarHuerfanos()
  const { avisar } = useAvisos()
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set())
  const [confirmando, setConfirmando] = useState(false)

  const lista = huerfanos.data ?? []
  const elegidos = lista.filter((o) => marcados.has(claveDeObjeto(o.bucket, o.ruta)))

  function marcar(clave: string, marcado: boolean) {
    const nuevo = new Set(marcados)
    if (marcado) nuevo.add(clave)
    else nuevo.delete(clave)
    setMarcados(nuevo)
  }

  async function confirmar() {
    try {
      const { borrados, sinBorrar } = await borrar.mutateAsync(elegidos)
      setMarcados(new Set())
      if (sinBorrar > 0) {
        avisar(
          'error',
          `Se borraron ${borrados} archivo(s); ${sinBorrar} no se borraron (ya tienen fila o el servidor no lo permitió).`,
        )
      } else {
        avisar('exito', `Se borraron ${borrados} archivo(s).`)
      }
    } catch (error) {
      avisar('error', mensajeDeError(error))
    } finally {
      setConfirmando(false)
    }
  }

  return (
    <Tarjeta
      titulo="Limpieza de archivos huérfanos"
      acciones={
        <Boton
          variante="secundario"
          onClick={() => void huerfanos.refetch()}
          cargando={huerfanos.isFetching}
          textoCargando="Buscando…"
        >
          Volver a buscar
        </Boton>
      }
    >
      <p className={estilos.nota}>
        Archivos guardados en el servidor que ya no tienen ninguna fila que los use. Revisa la
        lista, marca los que quieras quitar y confirma. Los archivos subidos en los últimos 10
        minutos no se listan (pueden ser una subida en curso).
      </p>
      {huerfanos.isPending && <Cargando texto="Buscando archivos huérfanos…" />}
      {huerfanos.isError && (
        <MensajeError
          titulo="No se pudieron buscar los archivos"
          mensaje={mensajeDeError(huerfanos.error)}
          alReintentar={() => void huerfanos.refetch()}
        />
      )}
      {huerfanos.isSuccess &&
        (lista.length === 0 ? (
          <EstadoVacio titulo="No hay archivos huérfanos." />
        ) : (
          <>
            <p className={estilos.nota}>
              {lista.length} archivo(s) sin fila · {tamanoLegible(bytesDeObjetos(lista))} en total.
            </p>
            <Tabla etiqueta="Archivos huérfanos">
              <thead>
                <tr>
                  <th scope="col">
                    <Casilla
                      etiqueta="Marcar todos"
                      checked={elegidos.length === lista.length}
                      onChange={(e) =>
                        setMarcados(
                          e.target.checked
                            ? new Set(lista.map((o) => claveDeObjeto(o.bucket, o.ruta)))
                            : new Set(),
                        )
                      }
                    />
                  </th>
                  <th scope="col">Carpeta de Storage</th>
                  <th scope="col">Ruta</th>
                  <th scope="col">Tamaño</th>
                  <th scope="col">Fecha</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((o) => {
                  const clave = claveDeObjeto(o.bucket, o.ruta)
                  return (
                    <tr key={clave}>
                      <td>
                        <Casilla
                          etiqueta={`Marcar ${o.ruta}`}
                          checked={marcados.has(clave)}
                          onChange={(e) => marcar(clave, e.target.checked)}
                        />
                      </td>
                      <td>{o.bucket}</td>
                      <td className={estilos.ruta}>{o.ruta}</td>
                      <td className={estilos.numero}>
                        {o.tamanoBytes === null ? '' : tamanoLegible(o.tamanoBytes)}
                      </td>
                      <td>{o.creado ? momentoParaMostrar(o.creado) : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </Tabla>
            <div className={estilos.acciones}>
              <Boton
                variante="peligro"
                disabled={elegidos.length === 0}
                onClick={() => setConfirmando(true)}
              >
                Borrar los marcados ({elegidos.length})
              </Boton>
            </div>
          </>
        ))}

      <DialogoConfirmacion
        abierto={confirmando}
        titulo="Borrar archivos huérfanos"
        textoConfirmar="Borrar archivos"
        peligroso
        procesando={borrar.isPending}
        alConfirmar={() => void confirmar()}
        alCancelar={() => setConfirmando(false)}
      >
        <p>
          Se borrarán {elegidos.length} archivo(s) ({tamanoLegible(bytesDeObjetos(elegidos))}) del
          servidor. No se puede deshacer. Antes de borrar se vuelve a comprobar que ninguno tenga
          fila.
        </p>
      </DialogoConfirmacion>
    </Tarjeta>
  )
}

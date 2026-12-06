import { useState } from 'react'
import { tamanoLegible } from '@/domain/respaldos'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import {
  Boton,
  Cargando,
  CampoTexto,
  DialogoConfirmacion,
  EstadoVacio,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import {
  useBorrarRespaldo,
  useCrearRespaldo,
  useRespaldos,
  useUrlDeRespaldo,
} from '../hooks/useRespaldos'
import type { Respaldo } from '../types'
import { momentoParaMostrar, numeroParaMostrar } from './formato'
import estilos from './reportes.module.css'

/**
 * Dirección → Respaldos (Fase 8.1, SOLO admin, decisión P14): respaldo completo en JSON (se
 * descarga y queda guardado en el servidor), lista con descarga y borrado. No restaura: ver
 * ADR-0013 (decisión pendiente de Duvan).
 */
export function RespaldosPage() {
  const lista = useRespaldos()
  const crear = useCrearRespaldo()
  const url = useUrlDeRespaldo()
  const borrar = useBorrarRespaldo()
  const { avisar } = useAvisos()
  const [nota, setNota] = useState('')
  const [porBorrar, setPorBorrar] = useState<Respaldo | null>(null)

  async function respaldar() {
    try {
      const r = await crear.mutateAsync(nota.trim() || null)
      const filas = numeroParaMostrar(r.totalFilas)
      if (r.errorAlGuardar) {
        avisar(
          'error',
          `Se descargó ${r.nombre} (${filas} filas), pero no quedó guardado en el servidor: ${r.errorAlGuardar}`,
        )
      } else {
        avisar('exito', `Se descargó ${r.nombre} (${filas} filas) y quedó guardado en el servidor.`)
        setNota('')
      }
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  async function descargar(r: Respaldo) {
    try {
      // Storage responde con "Content-Disposition: attachment": se descarga sin salir.
      window.location.assign(await url.mutateAsync(r))
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  async function confirmarBorrado() {
    if (!porBorrar) return
    try {
      const { archivoSinBorrar } = await borrar.mutateAsync(porBorrar)
      avisar(
        archivoSinBorrar ? 'error' : 'exito',
        archivoSinBorrar
          ? 'Se borró el respaldo de la lista, pero su archivo quedó en el servidor: quítalo en Limpieza.'
          : 'Respaldo borrado.',
      )
    } catch (error) {
      avisar('error', mensajeDeError(error))
    } finally {
      setPorBorrar(null)
    }
  }

  return (
    <>
      <Tarjeta titulo="Respaldo completo">
        <p className={estilos.nota}>
          Descarga un archivo JSON con todas las tablas de la base (vuelos, tripulación, aeronaves,
          mantenimiento, programación, horas, reportes, documentos y auditoría) y lo guarda también
          en el servidor. Los archivos adjuntos (PDF, imágenes) no entran: son archivos de Storage,
          no filas.
        </p>
        <div className={estilos.acciones}>
          <div className={estilos.campoNota}>
            <CampoTexto
              etiqueta="Nota (opcional)"
              value={nota}
              maxLength={200}
              onChange={(e) => setNota(e.target.value)}
            />
          </div>
          <Boton
            onClick={() => void respaldar()}
            cargando={crear.isPending}
            textoCargando="Creando el respaldo…"
          >
            Descargar respaldo
          </Boton>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Respaldos guardados">
        {lista.isPending && <Cargando texto="Cargando los respaldos…" />}
        {lista.isError && (
          <MensajeError
            titulo="No se pudieron cargar los respaldos"
            mensaje={mensajeDeError(lista.error)}
            alReintentar={() => void lista.refetch()}
          />
        )}
        {lista.isSuccess &&
          (lista.data.length === 0 ? (
            <EstadoVacio titulo="Todavía no hay respaldos guardados." />
          ) : (
            <Tabla etiqueta="Respaldos guardados">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Nota</th>
                  <th scope="col">Tamaño</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {lista.data.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{momentoParaMostrar(r.fecha)}</th>
                    <td>{r.nota ?? ''}</td>
                    <td className={estilos.numero}>
                      {r.tamanoBytes === null ? '' : tamanoLegible(r.tamanoBytes)}
                    </td>
                    <td>
                      <div className={estilos.acciones}>
                        <Boton
                          variante="secundario"
                          tamano="pequeno"
                          aria-label={`Descargar el respaldo del ${momentoParaMostrar(r.fecha)}`}
                          onClick={() => void descargar(r)}
                        >
                          Descargar
                        </Boton>
                        <Boton
                          variante="peligro"
                          tamano="pequeno"
                          aria-label={`Borrar el respaldo del ${momentoParaMostrar(r.fecha)}`}
                          onClick={() => setPorBorrar(r)}
                        >
                          Borrar
                        </Boton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          ))}
      </Tarjeta>

      <Tarjeta titulo="Restaurar un respaldo">
        <p className={estilos.nota}>
          La restauración todavía no está disponible: es una operación delicada (permisos por fila,
          disparadores y auditoría de la base) y queda pendiente de la decisión de Duvan. Las
          opciones y la recomendación están en el ADR-0013.
        </p>
      </Tarjeta>

      <DialogoConfirmacion
        abierto={porBorrar !== null}
        titulo="Borrar respaldo"
        textoConfirmar="Borrar respaldo"
        peligroso
        procesando={borrar.isPending}
        alConfirmar={() => void confirmarBorrado()}
        alCancelar={() => setPorBorrar(null)}
      >
        {porBorrar && (
          <p>
            Se borrará el respaldo del {momentoParaMostrar(porBorrar.fecha)}
            {porBorrar.nota ? ` («${porBorrar.nota}»)` : ''}. No se puede deshacer.
          </p>
        )}
      </DialogoConfirmacion>
    </>
  )
}

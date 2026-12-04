import { useId, useMemo, useState } from 'react'
import {
  certificadosVigentes,
  etiquetaDeCertificado,
  fechaDeVencimiento,
  type CertificadoTripulante,
} from '@/domain/vencimientos'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { Boton, DialogoConfirmacion, InsigniaAlerta, Tarjeta } from '@/shared/ui'
import { useEliminarCertificado } from '../hooks/useMutacionesTripulacion'
import {
  ETIQUETA_TIPO_CERTIFICADO,
  ETIQUETA_TIPO_CERTIFICADO_SINGULAR,
  TIPOS_CERTIFICADO,
  type Certificado,
  type TipoCertificado,
  type Tripulante,
} from '../types'
import { DialogoCertificado } from './DialogoCertificado'
import { avisoArchivosSinBorrar, detalleCertificado, textoVigencia } from './formato'
import { InsigniaVencimiento } from './InsigniaVencimiento'
import { ListaAdjuntos } from './ListaAdjuntos'
import estilos from './tripulacion.module.css'

type Edicion = { tipo: TipoCertificado; certificado?: Certificado } | null

function nombreCompleto(c: Certificado): string {
  return `${etiquetaDeCertificado(c).trim()}${c.fecha ? ` del ${fechaParaMostrar(c.fecha)}` : ''}`
}

interface ItemCertificadoProps {
  certificado: Certificado
  vigente: boolean
  hoy: string
  editable: boolean
  alEditar: () => void
  alEliminar: () => void
}

function ItemCertificado({
  certificado: c,
  vigente,
  hoy,
  editable,
  alEditar,
  alEliminar,
}: ItemCertificadoProps) {
  const vence = fechaDeVencimiento(c)
  const detalle = detalleCertificado(c)
  return (
    <li className={estilos.item}>
      <div className={estilos.itemDatos}>
        {detalle && <p className={estilos.itemTitulo}>{detalle}</p>}
        <p className={estilos.itemDetalle}>
          {`Fecha: ${c.fecha ? fechaParaMostrar(c.fecha) : 'sin fecha'} · Vigencia: ${textoVigencia(c)}`}
        </p>
        {!vigente ? (
          <InsigniaAlerta nivel="neutro">Histórico: hay uno más reciente</InsigniaAlerta>
        ) : (
          vence && <InsigniaVencimiento vence={vence} hoy={hoy} tipo={c.tipo} />
        )}
        <ListaAdjuntos certificado={c} nombreItem={nombreCompleto(c)} editable={editable} />
      </div>
      {editable && (
        <div className={estilos.itemAcciones}>
          <Boton
            variante="secundario"
            tamano="pequeno"
            aria-label={`Editar ${nombreCompleto(c)}`}
            onClick={alEditar}
          >
            Editar
          </Boton>
          <Boton
            variante="texto"
            tamano="pequeno"
            aria-label={`Eliminar ${nombreCompleto(c)}`}
            onClick={alEliminar}
          >
            Eliminar
          </Boton>
        </div>
      )}
    </li>
  )
}

interface SeccionCertificadosProps {
  tripulante: Pick<Tripulante, 'id' | 'certificados'>
  hoy: string
  editable: boolean
}

/**
 * Certificado médico, chequeos, cursos de tierra, simulador, cursos obligatorios y otros
 * cursos. De cada grupo solo el más reciente cuenta para el vencimiento (src/domain); los
 * demás se muestran como histórico.
 */
export function SeccionCertificados({ tripulante, hoy, editable }: SeccionCertificadosProps) {
  const idBase = useId()
  const { avisar } = useAvisos()
  const eliminar = useEliminarCertificado()
  const [edicion, setEdicion] = useState<Edicion>(null)
  const [porEliminar, setPorEliminar] = useState<Certificado | null>(null)
  const vigentes = useMemo(
    () => new Set<CertificadoTripulante>(certificadosVigentes(tripulante.certificados)),
    [tripulante.certificados],
  )

  async function confirmarEliminar() {
    if (!porEliminar) return
    try {
      const resultado = await eliminar.mutateAsync(porEliminar.id)
      avisar('exito', 'Ítem eliminado.')
      const aviso = avisoArchivosSinBorrar(resultado)
      if (aviso) avisar('info', aviso)
      setPorEliminar(null)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  const adjuntosPorEliminar = porEliminar?.adjuntos.length ?? 0

  return (
    <Tarjeta titulo="Certificados y cursos" nivel={3}>
      {TIPOS_CERTIFICADO.map((tipo) => {
        const lista = tripulante.certificados.filter((c) => c.tipo === tipo)
        const idTitulo = `${idBase}-${tipo}`
        return (
          <section key={tipo} className={estilos.seccion} aria-labelledby={idTitulo}>
            <div className={estilos.cabeceraSeccion}>
              <h4 id={idTitulo}>{ETIQUETA_TIPO_CERTIFICADO[tipo]}</h4>
              {editable && (
                <Boton
                  variante="secundario"
                  tamano="pequeno"
                  aria-label={`Agregar: ${ETIQUETA_TIPO_CERTIFICADO_SINGULAR[tipo]}`}
                  onClick={() => setEdicion({ tipo })}
                >
                  + Agregar
                </Boton>
              )}
            </div>
            {lista.length === 0 ? (
              <p className={estilos.vacio}>Sin registros.</p>
            ) : (
              <ul className={estilos.lista}>
                {lista.map((c) => (
                  <ItemCertificado
                    key={c.id}
                    certificado={c}
                    vigente={vigentes.has(c)}
                    hoy={hoy}
                    editable={editable}
                    alEditar={() => setEdicion({ tipo, certificado: c })}
                    alEliminar={() => setPorEliminar(c)}
                  />
                ))}
              </ul>
            )}
          </section>
        )
      })}

      {edicion && (
        <DialogoCertificado
          tripulanteId={tripulante.id}
          tipo={edicion.tipo}
          certificado={edicion.certificado}
          alCerrar={() => setEdicion(null)}
        />
      )}
      <DialogoConfirmacion
        abierto={porEliminar !== null}
        titulo="Eliminar ítem"
        textoConfirmar="Eliminar"
        peligroso
        procesando={eliminar.isPending}
        alConfirmar={() => void confirmarEliminar()}
        alCancelar={() => setPorEliminar(null)}
      >
        {`¿Eliminar ${porEliminar ? nombreCompleto(porEliminar) : ''}?` +
          (adjuntosPorEliminar === 1
            ? ' También se borrará su archivo adjunto.'
            : adjuntosPorEliminar > 1
              ? ` También se borrarán sus ${adjuntosPorEliminar} archivos adjuntos.`
              : '')}
      </DialogoConfirmacion>
    </Tarjeta>
  )
}

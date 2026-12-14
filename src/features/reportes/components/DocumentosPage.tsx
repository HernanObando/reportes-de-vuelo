import { useState } from 'react'
import {
  FILTRO_DOCUMENTOS_VACIO,
  filtrarDocumentos,
  ORIGENES_DE_DOCUMENTO,
  type FiltroDocumentos,
  type OrigenDeDocumento,
} from '@/domain/documentos'
import { etiquetaDeCertificado } from '@/features/tripulacion'
import {
  Boton,
  CampoSeleccion,
  CampoTexto,
  Cargando,
  EstadoVacio,
  MensajeError,
  Tabla,
  Tarjeta,
} from '@/shared/ui'
import { useAvisos } from '@/shared/hooks/useAvisos'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { useDocumentos, useUrlDeDocumento } from '../hooks/useDocumentos'
import type { Documento } from '../types'
import estilos from './reportes.module.css'

const ETIQUETA_ORIGEN = Object.fromEntries(
  ORIGENES_DE_DOCUMENTO.map((o) => [o.valor, o.etiqueta]),
) as Record<OrigenDeDocumento, string>

function textoDeDetalle({ detalle }: Documento): string {
  switch (detalle.clase) {
    case 'vuelo':
      return `${detalle.origen} → ${detalle.destino}`
    case 'mantenimiento':
      return detalle.tipo === 'ajuste' ? 'Ajuste manual' : 'Servicio realizado'
    case 'certificado':
      return detalle.nombreCurso || etiquetaDeCertificado(detalle.tipo)
    case 'simulador':
      return !detalle.equipo || detalle.equipo.trim() === '' ? 'Simulador' : detalle.equipo
    case 'externo':
      return `${detalle.compania}: ${detalle.origen} → ${detalle.destino}`
  }
}

/**
 * Dirección → Documentos (Fase 9.2b, paridad F5): todos los archivos subidos en vuelos,
 * mantenimiento, certificados, simulador y vuelos externos, con filtros. Solo lectura: ver y
 * descargar.
 */
export function DocumentosPage() {
  const consulta = useDocumentos()
  const url = useUrlDeDocumento()
  const { avisar } = useAvisos()
  const [filtro, setFiltro] = useState<FiltroDocumentos>(FILTRO_DOCUMENTOS_VACIO)
  const cambiar = (cambios: Partial<FiltroDocumentos>) => setFiltro((f) => ({ ...f, ...cambios }))

  if (consulta.isError) {
    return (
      <MensajeError
        mensaje={mensajeDeError(consulta.error)}
        alReintentar={() => void consulta.refetch()}
      />
    )
  }
  if (consulta.isPending) return <Cargando />

  const { documentos, aeronaves, tripulantes } = consulta.data
  const visibles = filtrarDocumentos(documentos, filtro)
  const matricula = (id: string | null) => aeronaves.find((a) => a.id === id)?.matricula ?? '—'
  // La aeronave de un vuelo externo no es de la flota: su matrícula escrita a mano, marcada.
  const aeronaveDe = (d: Documento) =>
    d.detalle.clase === 'externo' ? `${d.detalle.matricula} (externo)` : matricula(d.aeronaveId)
  const nombres = (ids: readonly string[]) =>
    ids.map((id) => tripulantes.find((t) => t.id === id)?.nombre ?? '—').join(', ') || '—'

  async function ver(d: Documento) {
    // La ventana se abre antes de pedir la URL para que el navegador no la bloquee.
    const ventana = window.open('', '_blank')
    if (ventana) ventana.opener = null
    try {
      const enlace = await url.mutateAsync({ bucket: d.bucket, ruta: d.ruta })
      if (ventana) ventana.location.href = enlace
      else window.location.assign(enlace)
    } catch (error) {
      ventana?.close()
      avisar('error', mensajeDeError(error))
    }
  }

  async function descargar(d: Documento) {
    try {
      window.location.assign(
        await url.mutateAsync({
          bucket: d.bucket,
          ruta: d.ruta,
          nombreDescarga: d.nombreArchivo,
        }),
      )
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  return (
    <>
      <Tarjeta titulo="Filtros">
        <div className={estilos.filtros}>
          <CampoTexto
            etiqueta="Mes"
            type="month"
            value={filtro.mes}
            onChange={(e) => cambiar({ mes: e.target.value })}
            ayuda="Déjalo vacío para ver todos los meses."
          />
          <CampoSeleccion
            etiqueta="Aeronave"
            value={filtro.aeronaveId}
            onChange={(e) => cambiar({ aeronaveId: e.target.value })}
            opciones={[
              { valor: '', etiqueta: '(Todas)' },
              ...aeronaves.map((a) => ({ valor: a.id, etiqueta: a.matricula })),
            ]}
          />
          <CampoSeleccion
            etiqueta="Tripulante"
            value={filtro.tripulanteId}
            onChange={(e) => cambiar({ tripulanteId: e.target.value })}
            opciones={[
              { valor: '', etiqueta: '(Todos)' },
              ...tripulantes.map((t) => ({ valor: t.id, etiqueta: t.nombre })),
            ]}
          />
          <CampoSeleccion
            etiqueta="Tipo de documento"
            value={filtro.origen}
            onChange={(e) => cambiar({ origen: e.target.value as OrigenDeDocumento | '' })}
            opciones={[
              { valor: '', etiqueta: '(Todos)' },
              ...ORIGENES_DE_DOCUMENTO.map((o) => ({ valor: o.valor, etiqueta: o.etiqueta })),
            ]}
          />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Documentos">
        <p aria-live="polite">
          <strong>{visibles.length}</strong> {visibles.length === 1 ? 'documento' : 'documentos'}
        </p>
        {visibles.length === 0 ? (
          <EstadoVacio titulo="No hay documentos con estos filtros." />
        ) : (
          <Tabla etiqueta="Documentos subidos">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Tipo</th>
                <th scope="col">Detalle</th>
                <th scope="col">Aeronave</th>
                <th scope="col">Tripulante</th>
                <th scope="col">Archivo</th>
                <th scope="col">
                  <span className="solo-lector">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((d) => (
                <tr key={d.id}>
                  <td>{d.fecha ? fechaParaMostrar(d.fecha) : '—'}</td>
                  <td>{ETIQUETA_ORIGEN[d.origen]}</td>
                  <td>{textoDeDetalle(d)}</td>
                  <td>{aeronaveDe(d)}</td>
                  <td>{nombres(d.tripulanteIds)}</td>
                  <td>{d.nombreArchivo}</td>
                  <td>
                    <Boton
                      variante="texto"
                      tamano="pequeno"
                      aria-label={`Ver ${d.nombreArchivo}`}
                      onClick={() => void ver(d)}
                    >
                      Ver
                    </Boton>
                    <Boton
                      variante="texto"
                      tamano="pequeno"
                      aria-label={`Descargar ${d.nombreArchivo}`}
                      onClick={() => void descargar(d)}
                    >
                      Descargar
                    </Boton>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </>
  )
}

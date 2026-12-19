import { ETIQUETA_DEL_DOCUMENTO_FIRMADO, ETIQUETA_DEL_FORMATO } from '@/domain/firmaDirector'
import { fechaParaMostrar } from '@/shared/utils/fechas'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { Cargando, EstadoVacio, MensajeError, Tabla, Tarjeta } from '@/shared/ui'
import { useDocumentosFirmados } from '../hooks/useSolicitudes'
import estilos from './aerocivil.module.css'
import { momentoParaMostrar } from './formato'

/**
 * Dirección → Documentos firmados (Fase 9.3c, solo el Director de operaciones): registro de cada
 * documento que salió con la firma (tipo, para quién, periodo, fecha y hora, quién firmó). Solo
 * lectura.
 */
export function DocumentosFirmadosPage() {
  const documentos = useDocumentosFirmados()
  return (
    <Tarjeta titulo="Documentos firmados">
      <p className={estilos.nota}>
        Cada documento que sale con tu firma queda registrado aquí. El registro no se puede cambiar.
      </p>
      {documentos.isPending && <Cargando texto="Cargando el registro…" />}
      {documentos.isError && (
        <MensajeError
          titulo="No se pudo cargar el registro de documentos firmados"
          mensaje={mensajeDeError(documentos.error)}
          alReintentar={() => void documentos.refetch()}
        />
      )}
      {documentos.isSuccess &&
        (documentos.data.length === 0 ? (
          <EstadoVacio titulo="Todavía no hay documentos firmados." />
        ) : (
          <Tabla etiqueta="Registro de documentos firmados">
            <thead>
              <tr>
                <th scope="col">Fecha y hora</th>
                <th scope="col">Documento</th>
                <th scope="col">Para quién</th>
                <th scope="col">Periodo</th>
                <th scope="col">Archivo</th>
                <th scope="col">Firmó</th>
              </tr>
            </thead>
            <tbody>
              {documentos.data.map((d) => (
                <tr key={d.id}>
                  <td>{momentoParaMostrar(d.firmadoEn)}</td>
                  <td>
                    {ETIQUETA_DEL_DOCUMENTO_FIRMADO[d.tipo]} ({ETIQUETA_DEL_FORMATO[d.formato]})
                    {d.deSolicitud ? ' · solicitud del piloto' : ''}
                  </td>
                  <td>{d.paraQuien}</td>
                  <td>
                    {fechaParaMostrar(d.desde)} al {fechaParaMostrar(d.hasta)}
                  </td>
                  <td className={estilos.nombreArchivo}>{d.nombreArchivo}</td>
                  <td>{d.firmadoPor ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        ))}
    </Tarjeta>
  )
}

import { useAvisos } from '@/shared/hooks/useAvisos'
import { mensajeDeError } from '@/shared/utils/mensajeDeError'
import { Boton } from '@/shared/ui'
import { useUrlDeArchivo } from '../hooks/useReportesAerocivil'
import estilos from './aerocivil.module.css'

export interface ArchivoDeLaLista {
  clave: string
  /** Qué es ("Control de vuelos") y su detalle ("generado el …"). */
  etiqueta: string
  detalle: string
  nombre: string
  ruta: string
}

export interface GrupoDeArchivos {
  /** Mes del grupo ("Diciembre de 2026"). */
  titulo: string
  archivos: ArchivoDeLaLista[]
}

/**
 * Archivos guardados agrupados por mes, con «Ver» (pestaña nueva) y «Descargar». Las URL son
 * temporales (60 s) y la RLS del bucket decide a quién se entregan: al director y al admin, y al
 * piloto solo las de las certificaciones que él pidió.
 */
export function ListaDeArchivados({
  grupos,
  etiqueta,
}: {
  grupos: GrupoDeArchivos[]
  etiqueta: string
}) {
  const { avisar } = useAvisos()
  const url = useUrlDeArchivo()

  async function ver(a: ArchivoDeLaLista) {
    // La ventana se abre antes de pedir la URL para que el navegador no la bloquee.
    const ventana = window.open('', '_blank')
    if (ventana) ventana.opener = null
    try {
      const enlace = await url.mutateAsync({ ruta: a.ruta })
      if (ventana) ventana.location.href = enlace
      else window.location.assign(enlace)
    } catch (error) {
      ventana?.close()
      avisar('error', mensajeDeError(error))
    }
  }

  async function descargar(a: ArchivoDeLaLista) {
    try {
      const enlace = await url.mutateAsync({ ruta: a.ruta, nombreDescarga: a.nombre })
      // Storage responde con "Content-Disposition: attachment": se descarga sin salir.
      window.location.assign(enlace)
    } catch (error) {
      avisar('error', mensajeDeError(error))
    }
  }

  return (
    <div className={estilos.archivo} aria-label={etiqueta} role="region">
      {grupos.map((g) => (
        <section key={g.titulo} className={estilos.grupo}>
          <h3 className={estilos.tituloGrupo}>{g.titulo}</h3>
          <ul className={estilos.archivados}>
            {g.archivos.map((a) => (
              <li key={a.clave} className={estilos.archivado}>
                <div>
                  <strong>{a.etiqueta}</strong>
                  <span className={estilos.descripcion}> · {a.detalle}</span>
                  <div className={estilos.nombreArchivo}>{a.nombre}</div>
                </div>
                <div className={estilos.botones}>
                  <Boton
                    variante="secundario"
                    aria-label={`Ver ${a.nombre}`}
                    onClick={() => void ver(a)}
                  >
                    Ver
                  </Boton>
                  <Boton
                    variante="secundario"
                    aria-label={`Descargar ${a.nombre}`}
                    onClick={() => void descargar(a)}
                  >
                    Descargar
                  </Boton>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

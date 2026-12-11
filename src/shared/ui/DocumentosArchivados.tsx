import { textoDeArchivado, type DocumentoArchivado } from '@/shared/utils/archivados'
import estilos from './DocumentosArchivados.module.css'

interface DocumentosArchivadosProps {
  archivados: readonly DocumentoArchivado[]
  /** Nombre accesible de la lista, por ejemplo "Documentos archivados del vuelo". */
  etiqueta: string
}

/**
 * Constancias de los documentos que se archivaron fuera de la app (Fase 9.2d, ADR-0018): el
 * nombre del archivo y «Documento archivado fuera de la app (paquete …, fecha)». Sin
 * constancias no muestra nada.
 */
export function DocumentosArchivados({ archivados, etiqueta }: DocumentosArchivadosProps) {
  if (archivados.length === 0) return null
  return (
    <ul className={estilos.lista} aria-label={etiqueta}>
      {archivados.map((a) => (
        <li key={a.id}>
          <span className={estilos.nombre}>{a.nombreArchivo}</span>
          <span className={estilos.texto}>{textoDeArchivado(a)}</span>
        </li>
      ))}
    </ul>
  )
}

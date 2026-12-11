/**
 * Documentos que se archivaron fuera de la app (Fase 9.2d, ADR-0018): en su lugar queda una
 * constancia (tabla adjuntos_archivados) con el nombre del archivo y el paquete (ZIP) donde quedó.
 * Lo comparten vuelos, mantenimiento y tripulación.
 */
import { fechaEnBogota } from '@/domain/tiempos'
import { fechaParaMostrar } from './fechas'

export interface DocumentoArchivado {
  id: string
  /** Id del vuelo, del servicio o del certificado al que pertenecía. */
  duenoId: string
  nombreArchivo: string
  /** Nombre del ZIP donde quedó, por ejemplo "documentos-2020-03.zip". */
  paqueteNombre: string
  /** Instante ISO en que se eliminó de la app. */
  archivadoEn: string
}

/** «Documento archivado fuera de la app (paquete documentos-2020-03.zip, 10/12/2026)». */
export function textoDeArchivado(documento: DocumentoArchivado): string {
  const fecha = fechaParaMostrar(fechaEnBogota(new Date(documento.archivadoEn)))
  return `Documento archivado fuera de la app (paquete ${documento.paqueteNombre}, ${fecha})`
}

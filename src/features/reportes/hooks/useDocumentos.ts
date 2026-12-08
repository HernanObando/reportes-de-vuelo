import { useMutation, useQuery } from '@tanstack/react-query'
import { urlDeAdjunto } from '@/shared/services/adjuntos'
import { consultarDocumentos } from '../services/documentosService'

/** Todos los documentos subidos. Se vuelve a leer cada vez que se abre la pantalla. */
export function useDocumentos() {
  return useQuery({ queryKey: ['reportes', 'documentos'], queryFn: consultarDocumentos })
}

/** URL temporal para ver un documento o, con `nombreDescarga`, para descargarlo. */
export function useUrlDeDocumento() {
  return useMutation({
    mutationFn: (p: { bucket: string; ruta: string; nombreDescarga?: string }) =>
      urlDeAdjunto(p.bucket, p.ruta, p.nombreDescarga),
  })
}

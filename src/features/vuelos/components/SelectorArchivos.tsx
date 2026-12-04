import { SelectorArchivos as SelectorArchivosCompartido } from '@/shared/ui'

interface SelectorArchivosProps {
  archivos: readonly File[]
  alCambiar: (archivos: File[]) => void
  /** Avisos de archivos rechazados (tipo o tamaño), junto al selector. */
  rechazados: readonly string[]
  alRechazar: (mensajes: string[]) => void
}

/** Documentos del vuelo: el selector compartido (src/shared/ui) con su etiqueta. */
export function SelectorArchivos(props: SelectorArchivosProps) {
  return <SelectorArchivosCompartido etiqueta="Documentos del vuelo" {...props} />
}

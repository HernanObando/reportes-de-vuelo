// Textos de presentación de la ficha (sin reglas de negocio: las vigencias vienen de
// src/domain/vencimientos.ts).
import { VIGENCIA_FIJA_MESES } from '@/domain/vencimientos'
import {
  CAMPOS_POR_TIPO,
  type Certificado,
  type ResultadoEliminacion,
  type TipoCertificado,
} from '../types'

/** "1 mes", "6 meses", "1 año", "2 años"… */
export function textoMeses(meses: number): string {
  if (meses % 12 === 0) return meses === 12 ? '1 año' : `${meses / 12} años`
  return meses === 1 ? '1 mes' : `${meses} meses`
}

function vigenciaFija(tipo: TipoCertificado): number | null {
  return tipo in VIGENCIA_FIJA_MESES
    ? VIGENCIA_FIJA_MESES[tipo as keyof typeof VIGENCIA_FIJA_MESES]
    : null
}

/** Vigencia de un certificado para mostrar. */
export function textoVigencia(c: Pick<Certificado, 'tipo' | 'vigenciaMeses'>): string {
  const fija = vigenciaFija(c.tipo)
  if (fija !== null) return textoMeses(fija)
  if (CAMPOS_POR_TIPO[c.tipo].vigencia === null) return 'No vence'
  if (c.vigenciaMeses && c.vigenciaMeses > 0) return textoMeses(c.vigenciaMeses)
  return CAMPOS_POR_TIPO[c.tipo].vigencia === 'libre' ? 'No vence' : 'Sin vigencia'
}

/** Etiqueta del campo fecha según el tipo (como CW_ROWS y cwSingle del prototipo). */
export function etiquetaFecha(tipo: TipoCertificado): string {
  if (tipo === 'medico') return 'Fecha de expedición'
  if (tipo === 'chequeo_vuelo') return 'Fecha del chequeo'
  const fija = vigenciaFija(tipo)
  return fija !== null ? `Fecha (vigencia ${textoMeses(fija)})` : 'Fecha'
}

/** Aeronave, posición, equipo o nombre del curso, unidos con " · ". */
export function detalleCertificado(
  c: Pick<Certificado, 'equipo' | 'posicion' | 'nombreCurso'>,
): string {
  return [c.nombreCurso, c.equipo, c.posicion].filter(Boolean).join(' · ')
}

/** Tamaño de archivo legible: "820 KB", "1,4 MB". */
export function tamanoLegible(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  return `${(kb / 1024).toLocaleString('es-CO', { maximumFractionDigits: 1 })} MB`
}

/** Aviso si al eliminar quedaron archivos sin borrar en Storage (huérfanos, sin fila). */
export function avisoArchivosSinBorrar(resultado: ResultadoEliminacion): string | null {
  return resultado.archivosSinBorrar > 0
    ? 'El registro se eliminó, pero no se pudo borrar el archivo del almacenamiento (queda oculto).'
    : null
}

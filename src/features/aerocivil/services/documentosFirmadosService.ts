/**
 * Registro de documentos firmados (Fase 9.3c, ADR-0022): una fila en documentos_firmados por
 * cada documento que sale con la firma del Director de operaciones (qué, para quién, periodo,
 * cuándo y quién firmó). Lo inserta el director al firmar, con la contraseña confirmada hace
 * poco (RLS); quién y cuándo los pone la base. Solo lectura en la app. Lanzan ErrorDeDatos.
 */
import type { FormatoDeDocumentoFirmado, TipoDeDocumentoFirmado } from '@/domain/firmaDirector'
import { aErrorDeDatos } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import type { DocumentoFirmado } from '../types'

export interface RegistroDeFirma {
  tipo: TipoDeDocumentoFirmado
  formato: FormatoDeDocumentoFirmado
  paraQuien: string
  tripulanteId?: string | null
  desde: string
  hasta: string
  nombreArchivo: string
  solicitudId?: string | null
}

const SIN_REGISTRO =
  'No se pudo registrar el documento firmado: vuelve a confirmar tu contraseña e inténtalo de nuevo. El documento no se entregó.'

/** Registra el documento firmado. Si falla, el documento no se entrega. */
export async function registrarDocumentoFirmado(registro: RegistroDeFirma): Promise<void> {
  const { error } = await supabase.from('documentos_firmados').insert({
    tipo: registro.tipo,
    formato: registro.formato,
    para_quien: registro.paraQuien.trim(),
    tripulante_id: registro.tripulanteId ?? null,
    periodo_desde: registro.desde,
    periodo_hasta: registro.hasta,
    nombre_archivo: registro.nombreArchivo,
    solicitud_id: registro.solicitudId ?? null,
  })
  if (error) throw aErrorDeDatos(error, { sin_permiso: SIN_REGISTRO })
}

/** Documentos firmados, del más reciente al más antiguo. */
export async function consultarDocumentosFirmados(): Promise<DocumentoFirmado[]> {
  const { data, error } = await supabase
    .from('documentos_firmados')
    .select(
      'id, tipo, formato, para_quien, periodo_desde, periodo_hasta, nombre_archivo, firmado_en, firmado_por_nombre, solicitud_id',
    )
    .order('firmado_en', { ascending: false })
  if (error) throw aErrorDeDatos(error)
  return (data ?? []).map((d) => ({
    id: d.id,
    tipo: d.tipo as TipoDeDocumentoFirmado,
    formato: d.formato as FormatoDeDocumentoFirmado,
    paraQuien: d.para_quien,
    desde: d.periodo_desde,
    hasta: d.periodo_hasta,
    nombreArchivo: d.nombre_archivo,
    firmadoEn: d.firmado_en,
    firmadoPor: d.firmado_por_nombre,
    deSolicitud: Boolean(d.solicitud_id),
  }))
}

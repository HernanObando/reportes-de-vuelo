/**
 * Solicitudes de certificado firmado (Fase 9.3c, ADR-0022): el piloto (o copiloto) pide desde
 * «Mis Datos» su certificación de horas firmada; el Director de operaciones la aprueba (se
 * genera el PDF con su firma, se registra y se guarda como certificado del piloto) o la rechaza
 * con un motivo que el piloto ve. RLS: el piloto crea y ve las suyas; el director de operaciones
 * las ve todas y las resuelve; la base exige la contraseña reciente para aprobar. El piloto nunca
 * lee la imagen de la firma: solo recibe el PDF firmado.
 */
import {
  errorDeLaSolicitud,
  errorDelRechazo,
  motivoONulo,
  type EstadoDeSolicitud,
} from '@/domain/solicitudesCertificado'
import { fechaEnBogota } from '@/domain/tiempos'
import { aErrorDeDatos, ErrorDeDatos, exigirFila } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import type { SolicitudDeCertificado } from '../types'
import { archivarCertificacion } from './archivoService'
import {
  consultarTripulantesCertificables,
  generarCertificacion,
  type FirmaDeCarta,
} from './cartasService'
import { registrarDocumentoFirmado } from './documentosFirmadosService'

const COLUMNAS =
  'id, tripulante_id, desde, hasta, motivo, estado, motivo_rechazo, created_at, resuelta_en, resuelta_por_nombre, documento_id'

interface FilaSolicitud {
  id: string
  tripulante_id: string
  desde: string
  hasta: string
  motivo: string | null
  estado: string
  motivo_rechazo: string | null
  created_at: string
  resuelta_en: string | null
  resuelta_por_nombre: string | null
  documento_id: string | null
}

const YA_RESUELTA = 'La solicitud ya fue resuelta o no existe. Recarga la lista.'

/** Completa las filas con el nombre del tripulante y el certificado aprobado. */
async function aSolicitudes(
  filas: readonly FilaSolicitud[],
  nombres: Map<string, string>,
): Promise<SolicitudDeCertificado[]> {
  const ids = filas.flatMap((f) => (f.documento_id ? [f.documento_id] : []))
  const documentos = new Map<string, { nombre: string; ruta: string }>()
  if (ids.length > 0) {
    const { data, error } = await supabase
      .from('documentos')
      .select('id, nombre, ruta')
      .in('id', ids)
    if (error) throw aErrorDeDatos(error)
    for (const d of data ?? []) documentos.set(d.id, { nombre: d.nombre, ruta: d.ruta })
  }
  return filas.map((f) => ({
    id: f.id,
    tripulanteId: f.tripulante_id,
    tripulante: nombres.get(f.tripulante_id) ?? '',
    desde: f.desde,
    hasta: f.hasta,
    motivo: f.motivo,
    estado: f.estado as EstadoDeSolicitud,
    motivoRechazo: f.motivo_rechazo,
    creadaEn: f.created_at,
    resueltaEn: f.resuelta_en,
    resueltaPor: f.resuelta_por_nombre,
    documento: f.documento_id ? (documentos.get(f.documento_id) ?? null) : null,
  }))
}

/** El piloto pide su certificado firmado para el periodo, con un motivo opcional. */
export async function crearSolicitud(
  tripulanteId: string,
  pedido: { desde: string; hasta: string; motivo?: string | null },
): Promise<void> {
  const problema = errorDeLaSolicitud(pedido)
  if (problema) throw new ErrorDeDatos('datos_invalidos', problema)
  const { error } = await supabase.from('solicitudes_certificado').insert({
    tripulante_id: tripulanteId,
    desde: pedido.desde,
    hasta: pedido.hasta,
    motivo: motivoONulo(pedido.motivo),
  })
  if (error) {
    throw aErrorDeDatos(error, {
      sin_permiso: 'No tienes permiso para pedir un certificado firmado.',
    })
  }
}

/** Solicitudes del propio tripulante, de la más reciente a la más antigua. */
export async function consultarMisSolicitudes(
  tripulanteId: string,
): Promise<SolicitudDeCertificado[]> {
  const { data, error } = await supabase
    .from('solicitudes_certificado')
    .select(COLUMNAS)
    .eq('tripulante_id', tripulanteId)
    .order('created_at', { ascending: false })
  if (error) throw aErrorDeDatos(error)
  return aSolicitudes(data ?? [], new Map())
}

/** Todas las solicitudes (Director de operaciones), con el nombre del tripulante. */
export async function consultarSolicitudes(): Promise<SolicitudDeCertificado[]> {
  const [solicitudes, tripulantes] = await Promise.all([
    supabase
      .from('solicitudes_certificado')
      .select(COLUMNAS)
      .order('created_at', { ascending: false }),
    supabase.from('tripulantes').select('id, nombre'),
  ])
  if (solicitudes.error) throw aErrorDeDatos(solicitudes.error)
  if (tripulantes.error) throw aErrorDeDatos(tripulantes.error)
  const nombres = new Map((tripulantes.data ?? []).map((t) => [t.id, t.nombre]))
  return aSolicitudes(solicitudes.data ?? [], nombres)
}

/** Rechaza la solicitud con el motivo que verá el piloto. */
export async function rechazarSolicitud(id: string, motivo: string): Promise<void> {
  const problema = errorDelRechazo(motivo)
  if (problema) throw new ErrorDeDatos('datos_invalidos', problema)
  const { data, error } = await supabase
    .from('solicitudes_certificado')
    .update({ estado: 'rechazada', motivo_rechazo: motivoONulo(motivo) })
    .eq('id', id)
    .eq('estado', 'pendiente')
    .select('id')
  if (error) {
    throw aErrorDeDatos(error, {
      sin_permiso: 'Solo el Director de operaciones resuelve las solicitudes.',
    })
  }
  exigirFila(data, YA_RESUELTA)
}

/**
 * Aprueba la solicitud: genera la certificación del periodo con la firma, la registra como
 * documento firmado, la guarda como certificado del piloto (él la descarga desde «Mis Datos») y
 * marca la solicitud aprobada. Llamar después de confirmar la contraseña.
 */
export async function aprobarSolicitud(
  solicitud: Pick<SolicitudDeCertificado, 'id' | 'tripulanteId' | 'desde' | 'hasta'>,
  firma: FirmaDeCarta,
  ahora: Date,
): Promise<void> {
  const tripulantes = await consultarTripulantesCertificables()
  const tripulante = tripulantes.find((t) => t.id === solicitud.tripulanteId)
  if (!tripulante) {
    throw new ErrorDeDatos('no_encontrado', 'El tripulante de la solicitud ya no está en la lista.')
  }
  const pedido = {
    tripulanteId: solicitud.tripulanteId,
    desde: solicitud.desde,
    hasta: solicitud.hasta,
    destinatario: '',
  }
  const archivo = await generarCertificacion(pedido, tripulantes, ahora, { firma })
  await registrarDocumentoFirmado({
    tipo: 'certificacion_horas',
    formato: 'pdf',
    paraQuien: tripulante.nombre,
    tripulanteId: tripulante.id,
    desde: solicitud.desde,
    hasta: solicitud.hasta,
    nombreArchivo: archivo.nombre,
    solicitudId: solicitud.id,
  })
  const documentoId = await archivarCertificacion(
    archivo,
    fechaEnBogota(ahora),
    tripulante.id,
    'No se pudo guardar el certificado del piloto.',
  )
  const { data, error } = await supabase
    .from('solicitudes_certificado')
    .update({ estado: 'aprobada', documento_id: documentoId })
    .eq('id', solicitud.id)
    .eq('estado', 'pendiente')
    .select('id')
  if (error) {
    throw aErrorDeDatos(error, {
      sin_permiso: 'La base no aceptó la aprobación: vuelve a confirmar tu contraseña.',
    })
  }
  exigirFila(data, YA_RESUELTA)
}

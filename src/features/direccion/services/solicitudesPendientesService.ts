/**
 * Contador de solicitudes de certificado firmado pendientes para el menú de Dirección
 * (Fase 9.3c). Solo lee los ids de las pendientes; las solicitudes se gestionan en el módulo
 * aerocivil (Dirección → Solicitudes de certificado). RLS: el director las lee.
 */
import { aErrorDeDatos } from '@/lib/errores'
import { supabase } from '@/lib/supabase'

export async function contarSolicitudesPendientes(): Promise<number> {
  const { data, error } = await supabase
    .from('solicitudes_certificado')
    .select('id')
    .eq('estado', 'pendiente')
  if (error) throw aErrorDeDatos(error)
  return data?.length ?? 0
}

/**
 * Validación del formulario «Reportar simulador» (Fase 9.3a, ADR-0019). Función pura: recibe lo
 * escrito en la pantalla y devuelve un mensaje por campo o la sesión lista para guardar.
 */
import { esFechaValida } from '@/domain/horas'
import { errorDeTiempo, minutosDeDuracion } from '@/domain/tiempos'
import { MAX_EQUIPO_SIMULADO, type DatosSesionSimulador } from '../types'

export interface ValoresSimulador {
  tripulanteId: string
  fecha: string
  /** "HH:MM" (campo de tiempo). */
  tiempo: string
  equipo: string
}

export type CampoSimulador = keyof ValoresSimulador | 'certificado'
export type ErroresSimulador = Partial<Record<CampoSimulador, string>>

export const MENSAJE_CERTIFICADO = 'Adjunta el certificado de la sesión (PDF, JPG o PNG).'

export type ResultadoSimulador =
  { ok: true; datos: DatosSesionSimulador } | { ok: false; errores: ErroresSimulador }

/**
 * `exigirCertificado`: al reportar una sesión nueva el certificado es obligatorio; al editar se
 * conserva el que ya tiene si no se elige otro.
 */
export function validarSesionSimulador(
  v: ValoresSimulador,
  certificado: { elegido: boolean; exigirCertificado: boolean },
): ResultadoSimulador {
  const e: ErroresSimulador = {}
  if (v.tripulanteId === '') e.tripulanteId = 'Elige el tripulante.'
  if (!esFechaValida(v.fecha)) e.fecha = 'Elige la fecha de la sesión.'
  const errorTiempo = errorDeTiempo(v.tiempo, 'duracion')
  const tiempoMin = minutosDeDuracion(v.tiempo) ?? 0
  if (errorTiempo) e.tiempo = errorTiempo
  else if (tiempoMin <= 0) e.tiempo = 'Escribe el tiempo de la sesión (HH:MM).'
  // Pendiente de Darío: la migración que hace sesiones_simulador.equipo opcional en la base
  // (20261212190000_descripcion_de_simulador_opcional.sql) no está aplicada; mientras tanto se
  // sigue exigiendo aquí, para no fallar al guardar por la restricción que aún existe en la base.
  const equipo = v.equipo.trim()
  if (equipo === '') e.equipo = 'Escribe la descripción del simulador (ej.: Simulador IFR estático).'
  else if (equipo.length > MAX_EQUIPO_SIMULADO) {
    e.equipo = `La descripción no puede pasar de ${MAX_EQUIPO_SIMULADO} caracteres.`
  }
  if (certificado.exigirCertificado && !certificado.elegido) e.certificado = MENSAJE_CERTIFICADO
  if (Object.keys(e).length > 0) return { ok: false, errores: e }
  return { ok: true, datos: { tripulanteId: v.tripulanteId, fecha: v.fecha, tiempoMin, equipo } }
}

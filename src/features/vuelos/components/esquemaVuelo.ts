/**
 * Validación del formulario "Registrar vuelo" (ADR-0006). Función pura: recibe lo escrito en
 * la pantalla (todo texto) y devuelve un mensaje por campo o el vuelo listo para guardar. Las
 * reglas de tiempos y combustible viven en src/domain; aquí solo se reparten los mensajes.
 */
import {
  validarCombustible,
  type TipoCombustible,
  type UnidadCombustible,
} from '@/domain/combustible'
import {
  calcularTiemposVuelo,
  formatearDuracion,
  parsearHora,
  type ResultadoTiemposVuelo,
} from '@/domain/tiempos'
import { MAX_OBSERVACIONES, TIPOS_VUELO, type DatosVuelo, type TipoVuelo } from '../types'

export interface ValoresVuelo {
  fecha: string
  aeronaveId: string
  tipoVuelo: string
  tipoVueloOtro: string
  origen: string
  destino: string
  numeroHoja: string
  pilotoId: string
  copilotoId: string
  /** Nombre del operador elegido ('' = ninguno). */
  operador: string
  horaEncendido: string
  horaApagado: string
  horaDespegue: string
  horaAterrizaje: string
  tiempoVisual: string
  tiempoInstrumentos: string
  combustibleTipo: string
  tanqueado: string
  tanqueadoUnidad: UnidadCombustible
  total: string
  totalUnidad: UnidadCombustible
  remanente: string
  remanenteUnidad: UnidadCombustible
  observaciones: string
}

export type CampoVuelo = keyof ValoresVuelo
export type ErroresVuelo = Partial<Record<CampoVuelo, string>>

export const VALORES_VUELO_VACIOS: ValoresVuelo = {
  fecha: '',
  aeronaveId: '',
  tipoVuelo: '',
  tipoVueloOtro: '',
  origen: '',
  destino: '',
  numeroHoja: '',
  pilotoId: '',
  copilotoId: '',
  operador: '',
  horaEncendido: '',
  horaApagado: '',
  horaDespegue: '',
  horaAterrizaje: '',
  tiempoVisual: '',
  tiempoInstrumentos: '',
  combustibleTipo: '',
  tanqueado: '',
  tanqueadoUnidad: 'lb',
  total: '',
  totalUnidad: 'lb',
  remanente: '',
  remanenteUnidad: 'lb',
  observaciones: '',
}

/** Lo que el formulario necesita saber del exterior para validar. */
export interface ContextoValidacion {
  /** Aeronaves activas (ids). */
  aeronaves: readonly string[]
  /** Códigos OACI de los aeropuertos activos. */
  aeropuertos: readonly string[]
}

export type ResultadoValidacion =
  { ok: true; datos: DatosVuelo } | { ok: false; errores: ErroresVuelo }

const FECHA = /^\d{4}-\d{2}-\d{2}$/
const MENSAJE_HORA = 'Escribe la hora como HH:MM, en formato de 24 horas.'
const MENSAJE_DURACION = 'Escribe la duración como H:MM (por ejemplo 1:30).'

/** "1:30" → "01:30" para reutilizar parsearHora; vacío sigue vacío. */
function normalizarDuracion(texto: string): string {
  const limpio = texto.trim()
  return limpio === '' ? '' : limpio.padStart(5, '0')
}

function esFechaReal(fecha: string): boolean {
  if (!FECHA.test(fecha)) return false
  const d = new Date(`${fecha}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === fecha
}

/** Texto "H:MM" de una duración o null. */
export function textoDuracion(minutos: number | undefined): string | null {
  return minutos === undefined ? null : formatearDuracion(minutos)
}

export function validarVuelo(v: ValoresVuelo, contexto: ContextoValidacion): ResultadoValidacion {
  const e: ErroresVuelo = {}

  if (!esFechaReal(v.fecha)) e.fecha = 'Elige la fecha del vuelo.'

  if (v.aeronaveId === '') e.aeronaveId = 'Elige la aeronave.'
  else if (!contexto.aeronaves.includes(v.aeronaveId)) {
    e.aeronaveId = 'Esa aeronave no está activa. Elige otra.'
  }

  const tipo = TIPOS_VUELO.find((t) => t.valor === v.tipoVuelo)
  if (!tipo) e.tipoVuelo = 'Elige el tipo de vuelo.'
  else if (tipo.valor === 'otro' && v.tipoVueloOtro.trim() === '') {
    e.tipoVueloOtro = 'Escribe cuál es el tipo de vuelo.'
  }

  const origen = v.origen.trim().toUpperCase()
  const destino = v.destino.trim().toUpperCase()
  if (origen === '') e.origen = 'Elige el aeropuerto de origen.'
  else if (!contexto.aeropuertos.includes(origen)) {
    e.origen = 'Ese aeropuerto no está en la lista de activos. Elige uno de la lista.'
  }
  if (destino === '') e.destino = 'Elige el aeropuerto de destino.'
  else if (!contexto.aeropuertos.includes(destino)) {
    e.destino = 'Ese aeropuerto no está en la lista de activos. Elige uno de la lista.'
  }

  if (v.pilotoId === '') e.pilotoId = 'Elige el piloto.'
  if (v.copilotoId !== '' && v.copilotoId === v.pilotoId) {
    e.copilotoId = 'El copiloto debe ser distinto del piloto.'
  }

  if (v.observaciones.length > MAX_OBSERVACIONES) {
    e.observaciones = `Las observaciones no pueden pasar de ${MAX_OBSERVACIONES} caracteres.`
  }

  // Horas: cada una en su campo; si todas son válidas se calculan los tiempos.
  const horas = ['horaEncendido', 'horaApagado', 'horaDespegue', 'horaAterrizaje'] as const
  for (const campo of horas) {
    if (parsearHora(v[campo]) === null) e[campo] = MENSAJE_HORA
  }
  const condiciones = [
    ['tiempoVisual', v.tiempoVisual],
    ['tiempoInstrumentos', v.tiempoInstrumentos],
  ] as const
  for (const [campo, texto] of condiciones) {
    if (texto.trim() !== '' && parsearHora(normalizarDuracion(texto)) === null) {
      e[campo] = MENSAJE_DURACION
    }
  }

  let tiempos: ResultadoTiemposVuelo | null = null
  if (!horas.some((c) => e[c]) && !e.tiempoVisual && !e.tiempoInstrumentos) {
    tiempos = calcularTiemposVuelo({
      encendido: v.horaEncendido,
      apagado: v.horaApagado,
      despegue: v.horaDespegue,
      aterrizaje: v.horaAterrizaje,
      visual: normalizarDuracion(v.tiempoVisual),
      instrumentos: normalizarDuracion(v.tiempoInstrumentos),
    })
    if (!tiempos.ok) {
      if (tiempos.error === 'vuelo_supera_total') {
        e.horaAterrizaje = `El tiempo de vuelo (despegue → aterrizaje) no puede superar el tiempo total (${formatearDuracion(tiempos.tiempoTotalMin ?? 0)}).`
      } else if (tiempos.error === 'condiciones_superan_total') {
        e.tiempoInstrumentos = `Visual + instrumentos (${formatearDuracion(tiempos.sumaCondicionesMin ?? 0)}) no pueden superar el tiempo total (${formatearDuracion(tiempos.tiempoTotalMin ?? 0)}).`
      } else {
        e.horaEncendido = MENSAJE_HORA
      }
    }
  }

  const combustible = validarCombustible({
    tipo: v.combustibleTipo === '' ? null : (v.combustibleTipo as TipoCombustible),
    tanqueado: { texto: v.tanqueado, unidad: v.tanqueadoUnidad },
    total: { texto: v.total, unidad: v.totalUnidad },
    remanente: { texto: v.remanente, unidad: v.remanenteUnidad },
  })
  if (!combustible.ok) {
    switch (combustible.error) {
      case 'tipo_requerido':
        e.combustibleTipo = 'Elige el tipo de combustible (Jet A1 o AVGAS).'
        break
      case 'total_y_remanente_requeridos':
        e.total = 'Escribe el total en la aeronave y el remanente (números de 0 o más).'
        break
      case 'remanente_supera_total':
        e.remanente = 'El remanente no puede superar el total en la aeronave.'
        break
      case 'tanqueado_supera_total':
        e.tanqueado = 'Lo tanqueado no puede superar el total en la aeronave.'
        break
    }
  }

  if (Object.keys(e).length > 0 || !tiempos || !tiempos.ok || !combustible.ok || !tipo) {
    return { ok: false, errores: e }
  }

  const datos: DatosVuelo = {
    fecha: v.fecha,
    aeronaveId: v.aeronaveId,
    pilotoId: v.pilotoId,
    copilotoId: v.copilotoId === '' ? null : v.copilotoId,
    operador: v.operador.trim() === '' ? null : v.operador.trim(),
    origen,
    destino,
    horaEncendido: v.horaEncendido,
    horaApagado: v.horaApagado,
    horaDespegue: v.horaDespegue,
    horaAterrizaje: v.horaAterrizaje,
    tiempoTotalMin: tiempos.tiempoTotalMin,
    tiempoVueloMin: tiempos.tiempoVueloMin,
    tiempoVisualMin: v.tiempoVisual.trim() === '' ? null : tiempos.tiempoVisualMin,
    tiempoInstrumentosMin:
      v.tiempoInstrumentos.trim() === '' ? null : tiempos.tiempoInstrumentosMin,
    tipoVuelo: tipo.valor as TipoVuelo,
    tipoVueloOtro: tipo.valor === 'otro' ? v.tipoVueloOtro.trim() : null,
    numeroHoja: v.numeroHoja.trim() === '' ? null : v.numeroHoja.trim(),
    combustible: combustible.datos,
    observaciones: v.observaciones.trim() === '' ? null : v.observaciones.trim(),
  }
  return { ok: true, datos }
}

const texto = (n: number | null | undefined): string =>
  n === null || n === undefined ? '' : String(n)

/** Vuelo guardado → valores del formulario (para editarlo). */
export function valoresDeVuelo(d: DatosVuelo): ValoresVuelo {
  const c = d.combustible
  return {
    fecha: d.fecha,
    aeronaveId: d.aeronaveId,
    tipoVuelo: d.tipoVuelo,
    tipoVueloOtro: d.tipoVueloOtro ?? '',
    origen: d.origen,
    destino: d.destino,
    numeroHoja: d.numeroHoja ?? '',
    pilotoId: d.pilotoId,
    copilotoId: d.copilotoId ?? '',
    operador: d.operador ?? '',
    horaEncendido: d.horaEncendido,
    horaApagado: d.horaApagado,
    horaDespegue: d.horaDespegue,
    horaAterrizaje: d.horaAterrizaje,
    tiempoVisual: d.tiempoVisualMin === null ? '' : formatearDuracion(d.tiempoVisualMin),
    tiempoInstrumentos:
      d.tiempoInstrumentosMin === null ? '' : formatearDuracion(d.tiempoInstrumentosMin),
    combustibleTipo: c?.tipo ?? '',
    tanqueado: texto(c?.tanqueado?.valor),
    tanqueadoUnidad: c?.tanqueado?.unidad ?? 'lb',
    total: texto(c?.total?.valor),
    totalUnidad: c?.total?.unidad ?? 'lb',
    remanente: texto(c?.remanente?.valor),
    remanenteUnidad: c?.remanente?.unidad ?? 'lb',
    observaciones: d.observaciones ?? '',
  }
}

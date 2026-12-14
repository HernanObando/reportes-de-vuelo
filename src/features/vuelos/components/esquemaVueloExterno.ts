/**
 * Validación del formulario «Registrar vuelo externo» (Fase 9.3b, ADR-0021). Función pura: recibe
 * lo escrito en la pantalla y devuelve un mensaje por campo o el vuelo listo para guardar. El tiempo
 * total es de encendido a apagado (con cruce de medianoche), como en «Registrar vuelo».
 */
import { CLASES_DE_AERONAVE } from '@/domain/bitacora'
import { esFechaValida } from '@/domain/horas'
import { esReferenciaHoraria } from '@/domain/referenciaHoraria'
import {
  diferenciaMinutos,
  errorDeTiempo,
  formatearDuracion,
  formatearTiempoEscrito,
  minutosDeDuracion,
} from '@/domain/tiempos'
import { esCargoExterno } from '@/domain/vuelosExternos'
import {
  MAX_COMPANIA_EXTERNA,
  MAX_MARCA_EXTERNA,
  MAX_MATRICULA_EXTERNA,
  MAX_MOTOR_EXTERNO,
  MAX_TIPO_EXTERNO,
  type DatosVueloExterno,
} from '../types'
import { MENSAJE_OACI, MENSAJE_REFERENCIA, OACI } from './esquemaVuelo'

/** Lo escrito en el formulario (todo texto). Horas y tiempos "HH:MM" (campo de tiempo). */
export interface ValoresVueloExterno {
  tripulanteId: string
  fecha: string
  marca: string
  clase: string
  tipo: string
  matricula: string
  motor: string
  hp: string
  origen: string
  destino: string
  compania: string
  cargo: string
  referenciaHoraria: string
  horaEncendido: string
  horaApagado: string
  tiempoInstrumentos: string
}

export type CampoVueloExterno = keyof ValoresVueloExterno
export type ErroresVueloExterno = Partial<Record<CampoVueloExterno, string>>

export type ResultadoVueloExterno =
  { ok: true; datos: DatosVueloExterno } | { ok: false; errores: ErroresVueloExterno }

export const MENSAJE_COMPANIA = 'Escribe la compañía u operador del vuelo.'
export const MENSAJE_CARGO = 'Escoge tu cargo en ese vuelo.'
export const MENSAJE_MISMA_HORA = 'El apagado no puede ser a la misma hora que el encendido.'

/** Texto obligatorio con un máximo de caracteres. */
function obligatorio(
  texto: string,
  maximo: number,
  faltante: string,
  nombre: string,
): { valor: string; error?: string } {
  const valor = texto.trim()
  if (valor === '') return { valor, error: faltante }
  if (valor.length > maximo) {
    return { valor, error: `${nombre} no puede pasar de ${maximo} caracteres.` }
  }
  return { valor }
}

export function validarVueloExterno(v: ValoresVueloExterno): ResultadoVueloExterno {
  const e: ErroresVueloExterno = {}

  if (v.tripulanteId === '') e.tripulanteId = 'Elige el tripulante.'
  if (!esFechaValida(v.fecha)) e.fecha = 'Elige la fecha del vuelo.'

  // Aeronave escrita a mano (no es de la flota).
  const marca = obligatorio(
    v.marca,
    MAX_MARCA_EXTERNA,
    'Escribe la marca de la aeronave.',
    'La marca',
  )
  if (marca.error) e.marca = marca.error
  const clase = CLASES_DE_AERONAVE.find((c) => c === v.clase)
  if (!clase) e.clase = 'Escoge la clase (Bimo o Mono).'
  const tipo = obligatorio(
    v.tipo,
    MAX_TIPO_EXTERNO,
    'Escribe el tipo de aeronave (ej. C208).',
    'El tipo',
  )
  if (tipo.error) e.tipo = tipo.error
  const matricula = obligatorio(
    v.matricula.toUpperCase(),
    MAX_MATRICULA_EXTERNA,
    'Escribe la matrícula de la aeronave.',
    'La matrícula',
  )
  if (matricula.error) e.matricula = matricula.error
  const motor = v.motor.trim()
  if (motor.length > MAX_MOTOR_EXTERNO) {
    e.motor = `El motor no puede pasar de ${MAX_MOTOR_EXTERNO} caracteres.`
  }
  const hpTexto = v.hp.trim()
  const hp = hpTexto === '' ? null : Number(hpTexto)
  if (hp !== null && (!/^\d+$/.test(hpTexto) || hp <= 0)) {
    e.hp = 'Los H.P. son un número entero mayor que 0.'
  }

  const origen = v.origen.trim().toUpperCase()
  const destino = v.destino.trim().toUpperCase()
  if (origen === '') e.origen = 'Escribe el código OACI de origen (4 letras, ej. SKBO).'
  else if (!OACI.test(origen)) e.origen = MENSAJE_OACI
  if (destino === '') e.destino = 'Escribe el código OACI de destino (4 letras, ej. SKBO).'
  else if (!OACI.test(destino)) e.destino = MENSAJE_OACI

  const compania = obligatorio(v.compania, MAX_COMPANIA_EXTERNA, MENSAJE_COMPANIA, 'La compañía')
  if (compania.error) e.compania = compania.error
  const cargo = esCargoExterno(v.cargo) ? v.cargo : null
  if (!cargo) e.cargo = MENSAJE_CARGO

  // Referencia horaria: obligatoria y sin opción preseleccionada, como en «Registrar vuelo».
  const referencia = esReferenciaHoraria(v.referenciaHoraria) ? v.referenciaHoraria : null
  if (!referencia) e.referenciaHoraria = MENSAJE_REFERENCIA

  const errorEncendido = errorDeTiempo(v.horaEncendido, 'hora')
  if (errorEncendido) e.horaEncendido = errorEncendido
  const errorApagado = errorDeTiempo(v.horaApagado, 'hora')
  if (errorApagado) e.horaApagado = errorApagado
  // "800" y "8:00" se guardan como "08:00".
  const horaEncendido = formatearTiempoEscrito(v.horaEncendido, 'hora')
  const horaApagado = formatearTiempoEscrito(v.horaApagado, 'hora')
  const tiempoTotalMin =
    errorEncendido || errorApagado ? null : diferenciaMinutos(horaEncendido, horaApagado)
  if (tiempoTotalMin === 0) e.horaApagado = MENSAJE_MISMA_HORA

  const errorInstrumentos = errorDeTiempo(v.tiempoInstrumentos, 'duracion')
  const instrumentos =
    v.tiempoInstrumentos.trim() === '' ? null : minutosDeDuracion(v.tiempoInstrumentos)
  if (errorInstrumentos) e.tiempoInstrumentos = errorInstrumentos
  else if (instrumentos !== null && tiempoTotalMin !== null && instrumentos > tiempoTotalMin) {
    e.tiempoInstrumentos = `Los instrumentos no pueden superar el tiempo total (${formatearDuracion(tiempoTotalMin)}).`
  }

  if (Object.keys(e).length > 0 || tiempoTotalMin === null || !clase || !cargo || !referencia) {
    return { ok: false, errores: e }
  }
  return {
    ok: true,
    datos: {
      tripulanteId: v.tripulanteId,
      fecha: v.fecha,
      marca: marca.valor,
      clase,
      tipo: tipo.valor,
      matricula: matricula.valor,
      motor: motor === '' ? null : motor,
      hp,
      origen,
      destino,
      compania: compania.valor,
      cargo,
      referenciaHoraria: referencia,
      horaEncendido,
      horaApagado,
      tiempoTotalMin,
      tiempoInstrumentosMin: instrumentos === 0 ? null : instrumentos,
    },
  }
}

/**
 * Datos y Excel de la bitácora de horas de pilotos (Fase 9.3a, ADR-0019). Los vuelos del piloto
 * (como piloto y como copiloto) y sus sesiones de simulador hasta el último día del periodo; las
 * cuentas las hace src/domain/bitacora. La base decide qué ve cada rol (RLS): el piloto solo lo
 * suyo.
 */
import urlBitacora from '@/assets/plantillas/bitacora-pilotos.xlsx?url'
import {
  nombreDeArchivoDeBitacora,
  type AeronaveDeBitacora,
  type Bitacora,
  type PeriodoDeBitacora,
  type SesionDeSimulador,
  type VueloDeBitacora,
} from '@/domain/bitacora'
import { referenciaDe } from '@/domain/referenciaHoraria'
import { horaDeLaBase } from '@/domain/tiempos'
import { etiquetaTipoVuelo, TIPOS_VUELO, type TipoVuelo } from '@/features/vuelos'
import { ErrorDeDatos } from '@/lib/errores'
import { supabase } from '@/lib/supabase'
import { leerTodas } from './horasService'

const COLUMNAS_VUELO =
  'id, fecha, piloto_id, copiloto_id, aeronave_id, origen, destino, hora_encendido, hora_apagado, referencia_horaria, tiempo_total_min, tiempo_instrumentos_min, tipo_vuelo, tipo_vuelo_otro'

/** Vuelo de la bitácora antes de unirlo con su aeronave. */
export type VueloSinAeronave = Omit<VueloDeBitacora, 'aeronave'> & { aeronaveId: string }

const hora = (texto: string | null) => (texto ? horaDeLaBase(texto) : null)

const VALORES_TIPO_VUELO: readonly string[] = TIPOS_VUELO.map((t) => t.valor)
const tipoVueloValido = (t: string | null): t is TipoVuelo =>
  t !== null && VALORES_TIPO_VUELO.includes(t)
/** Sus horas van en ESCUELA DE ENTRENAMIENTO de la bitácora (decisión de Darío, 12-dic-2026). */
const TIPO_VUELO_ENTRENAMIENTO: TipoVuelo = 'entrenamiento'

async function vuelosComo(
  columna: 'piloto_id' | 'copiloto_id',
  tripulanteId: string,
  hasta: string,
): Promise<VueloSinAeronave[]> {
  const filas = await leerTodas((primera, ultima) =>
    supabase
      .from('vuelos')
      .select(COLUMNAS_VUELO)
      .eq(columna, tripulanteId)
      .lte('fecha', hasta)
      .order('fecha')
      .order('id')
      .range(primera, ultima),
  )
  return filas.map((v) => ({
    id: v.id,
    fecha: v.fecha,
    pilotoId: v.piloto_id,
    copilotoId: v.copiloto_id,
    aeronaveId: v.aeronave_id,
    origen: v.origen,
    destino: v.destino,
    horaEncendido: hora(v.hora_encendido),
    horaApagado: hora(v.hora_apagado),
    referencia: referenciaDe(v.referencia_horaria),
    tiempoTotalMin: v.tiempo_total_min,
    tiempoInstrumentosMin: v.tiempo_instrumentos_min,
    tipoVueloEtiqueta: tipoVueloValido(v.tipo_vuelo)
      ? etiquetaTipoVuelo({ tipoVuelo: v.tipo_vuelo, tipoVueloOtro: v.tipo_vuelo_otro })
      : null,
    esEntrenamiento: v.tipo_vuelo === TIPO_VUELO_ENTRENAMIENTO,
  }))
}

/**
 * Todos los vuelos del tripulante hasta `hasta` (incluido), como piloto o como copiloto. Los
 * anteriores al periodo hacen falta para el TOTAL ANTERIOR (la fecha de corte la aplica el dominio).
 */
export async function consultarVuelosDeBitacora(
  tripulanteId: string,
  hasta: string,
): Promise<VueloSinAeronave[]> {
  const [comoPiloto, comoCopiloto] = await Promise.all([
    vuelosComo('piloto_id', tripulanteId, hasta),
    vuelosComo('copiloto_id', tripulanteId, hasta),
  ])
  return [...comoPiloto, ...comoCopiloto]
}

/**
 * Sesiones de simulador del tripulante hasta `hasta` (incluido): cada una es un renglón de la
 * bitácora (columna SIMULADOR). No cuentan en ninguna otra parte de la app.
 */
export async function consultarSesionesDeBitacora(
  tripulanteId: string,
  hasta: string,
): Promise<SesionDeSimulador[]> {
  const filas = await leerTodas((primera, ultima) =>
    supabase
      .from('sesiones_simulador')
      .select('id, tripulante_id, fecha, equipo, tiempo_min')
      .eq('tripulante_id', tripulanteId)
      .lte('fecha', hasta)
      .order('fecha')
      .order('id')
      .range(primera, ultima),
  )
  return filas.map((s) => ({
    id: s.id,
    tripulanteId: s.tripulante_id,
    fecha: s.fecha,
    equipo: s.equipo,
    tiempoMin: s.tiempo_min,
  }))
}

/** Une cada vuelo con las características de su aeronave (vacías si no está en la flota). */
export function unirConAeronaves(
  vuelos: readonly VueloSinAeronave[],
  aeronaves: readonly AeronaveDeBitacora[],
): VueloDeBitacora[] {
  const porId = new Map(aeronaves.map((a) => [a.id, a]))
  return vuelos.map(({ aeronaveId, ...v }) => ({
    ...v,
    aeronave: porId.get(aeronaveId) ?? {
      id: aeronaveId,
      matricula: '',
      marca: null,
      clase: null,
      tipo: null,
      marcaMotor: null,
      hp: null,
    },
  }))
}

async function descargarPlantilla(): Promise<ArrayBuffer> {
  let respuesta: Response
  try {
    respuesta = await fetch(urlBitacora)
  } catch {
    throw new ErrorDeDatos(
      'sin_conexion',
      'No se pudo descargar la plantilla. Revisa la conexión e inténtalo de nuevo.',
    )
  }
  if (!respuesta.ok) {
    throw new ErrorDeDatos('no_encontrado', 'No se pudo descargar la plantilla de la bitácora.')
  }
  return respuesta.arrayBuffer()
}

export interface PeticionDeBitacora {
  piloto: string
  periodo: PeriodoDeBitacora
  bitacora: Bitacora
}

/** Libro de Excel de la bitácora sobre la plantilla de Darío, listo para descargar. */
export async function generarExcelDeBitacora(
  p: PeticionDeBitacora,
): Promise<{ nombre: string; datos: Uint8Array }> {
  const [plantilla, excel] = await Promise.all([descargarPlantilla(), import('@/lib/excel')])
  const { datos } = await excel.generarLibroBitacora(plantilla, p)
  return { nombre: nombreDeArchivoDeBitacora(p.piloto, p.periodo), datos }
}

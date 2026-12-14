/**
 * Bitácora de horas de pilotos (Fase 9.3a, ADR-0019). Reglas decididas por Darío el 12-dic-2026.
 *
 * - Un renglón por FECHA (la reportada en el vuelo) y AERONAVE. Los vuelos del renglón van por hora
 *   Colombia y las ETAPAS se encadenan («SKGY - SKPE - SKGY»); si un vuelo no sale de donde llegó
 *   el anterior, se separa con « / » («SKGY - SKPE / SKAR - SKGY»).
 * - Columna según el cargo en ese vuelo: copiloto → COPILOTO; piloto → AUTÓNOMO. Un vuelo de tipo
 *   «Entrenamiento» va en ESCUELA DE ENTRENAMIENTO sin importar el cargo: Día → DOBLE COM Día,
 *   Noche → NOCHE, Instrum → INSTRUM. SIM; SOLO no se usa (decisión de Darío, 12-dic-2026).
 * - Todo sale del TIEMPO TOTAL del reporte (encendido a apagado), no del tiempo de vuelo:
 *   Instrum = instrumentos reportados; Día = tiempo total − instrumentos; NOCHE = minutos entre
 *   ENCENDIDO y APAGADO que caen entre 18:00 y 06:00 hora Colombia (también al cruzar la
 *   medianoche). La noche se descuenta primero de Día y, si no alcanza, de Instrum. Así
 *   Día + Noche + Instrum = tiempo total del vuelo.
 * - Las horas de un vuelo reportado en UTC se pasan a hora Colombia (UTC − 5 h, ADR-0020): el mismo
 *   vuelo reportado en COL o en UTC da la misma bitácora.
 * - TIEMPO TOTAL (X) de un renglón = suma de sus casillas de vuelo (Escuela + Copiloto + Autónomo).
 *   El SIMULADOR (M) nunca suma en el tiempo total.
 * - Cada sesión de simulador va en su propio renglón: «-» en las columnas del avión, OBSERVACIONES
 *   siempre dice «Simulador», ETAPAS lleva la descripción que escribió quien la reportó (o «-» si
 *   no escribió nada) y el tiempo va en ENTRENADOR; el resto queda en blanco (decisión de Darío,
 *   12-dic-2026).
 * - OBSERVACIONES de un renglón de vuelo: los tipos de vuelo escogidos al registrar cada vuelo del
 *   renglón, sin repetir, en el orden en que se volaron, separados por « / » («Comercial /
 *   Traslado»); un vuelo sin tipo no agrega nada, y si ninguno tiene tipo, «-» (decisión de Darío,
 *   12-dic-2026).
 * - Vuelos «por verificar» (no se calculan): sin hora de encendido o de apagado, o con
 *   instrumentos mayores que el tiempo total. El director los corrige editando el vuelo.
 * - TOTAL ANTERIOR = horas de la última bitácora del piloto + vuelos y sesiones de la app DESPUÉS de
 *   la fecha de esa bitácora y antes del periodo. Lo de esa fecha o antes no se cuenta: ya está en
 *   la bitácora en papel.
 * - Vuelos externos (Fase 9.3b, ADR-0021; decisiones de Darío, 14-dic-2026): cada uno en su propio
 *   renglón (no se une con los vuelos de la compañía del mismo día), ordenado con los demás por
 *   hora Colombia; las características del avión son las escritas a mano, ETAPAS = origen - destino
 *   y OBSERVACIONES = «Vuelo externo – <compañía>». Día, noche e instrumentos con las mismas reglas;
 *   las horas van en las columnas de su cargo: Copiloto → COPILOTO, Autónomo → AUTÓNOMO,
 *   Entrenamiento → ESCUELA. Suman en TIEMPO TOTAL.
 *
 * Funciones puras: sin React ni E/S. Las horas en minutos enteros; las fechas "AAAA-MM-DD".
 */
import { esFechaValida, partesDeFecha } from './horas'
import { PLANTILLA_BITACORA, type ColumnaDeHorasDeBitacora } from './plantillas'
import { finDelMes, NOMBRES_DE_MES } from './reportesAerocivil'
import {
  horaEnColombia,
  minutoDeOrdenEnColombia,
  type ReferenciaHoraria,
} from './referenciaHoraria'
import { formatearDuracion, MINUTOS_POR_DIA, parsearHora } from './tiempos'
import { observacionesDeVueloExterno, type CargoExterno } from './vuelosExternos'

/** Inicio y fin de la noche, hora Colombia (equivale a 23:00–11:00 UTC). Único lugar. */
export const INICIO_DE_LA_NOCHE = '18:00'
export const FIN_DE_LA_NOCHE = '06:00'

/** Renglones de datos por hoja de la bitácora (filas 3 a 13 de la plantilla). */
export const RENGLONES_POR_HOJA = PLANTILLA_BITACORA.renglonesPorHoja

/** Columnas de horas en el orden de la plantilla (M … X). */
export const COLUMNAS_DE_HORAS = Object.keys(
  PLANTILLA_BITACORA.columnasDeHoras,
) as ColumnaDeHorasDeBitacora[]

/** Casillas de vuelo (Escuela N–Q, Copiloto R–T y Autónomo U–W): las que suman en X. */
export const COLUMNAS_DE_VUELO: readonly ColumnaDeHorasDeBitacora[] = COLUMNAS_DE_HORAS.filter(
  (c) => c !== 'simulador' && c !== 'tiempoTotal',
)

/** Minutos de cada columna de horas. */
export type HorasDeBitacora = Record<ColumnaDeHorasDeBitacora, number>

/** Grupo y nombre de cada columna, como los muestra la plantilla (pantalla y formularios). */
export const ETIQUETA_DE_COLUMNA: Record<
  ColumnaDeHorasDeBitacora,
  { grupo: string; nombre: string }
> = {
  simulador: { grupo: 'Simulador', nombre: 'Entrenador' },
  escuelaDobleComando: { grupo: 'Escuela de entrenamiento', nombre: 'Doble comando día' },
  escuelaSolo: { grupo: 'Escuela de entrenamiento', nombre: 'Solo' },
  escuelaNoche: { grupo: 'Escuela de entrenamiento', nombre: 'Noche' },
  escuelaInstrumentosSim: { grupo: 'Escuela de entrenamiento', nombre: 'Instrum. sim.' },
  copilotoDia: { grupo: 'Copiloto', nombre: 'Día' },
  copilotoNoche: { grupo: 'Copiloto', nombre: 'Noche' },
  copilotoInstrumentos: { grupo: 'Copiloto', nombre: 'Instrum.' },
  autonomoDia: { grupo: 'Autónomo', nombre: 'Día' },
  autonomoNoche: { grupo: 'Autónomo', nombre: 'Noche' },
  autonomoInstrumentos: { grupo: 'Autónomo', nombre: 'Instrum.' },
  tiempoTotal: { grupo: 'Tiempo total', nombre: 'Tiempo total' },
}

/** «Copiloto · Día», o solo el nombre si coincide con el grupo. */
export function etiquetaDeColumna(columna: ColumnaDeHorasDeBitacora): string {
  const { grupo, nombre } = ETIQUETA_DE_COLUMNA[columna]
  return grupo === nombre ? nombre : `${grupo} · ${nombre}`
}

export type ClaseDeAeronave = 'Bimo' | 'Mono'
export const CLASES_DE_AERONAVE: readonly ClaseDeAeronave[] = ['Bimo', 'Mono']

/** Características del avión (columnas B a G). */
export interface AeronaveDeBitacora {
  id: string
  matricula: string
  marca: string | null
  clase: ClaseDeAeronave | null
  tipo: string | null
  /** Motor (MARCA MOTOR), por ejemplo PT6A. */
  marcaMotor: string | null
  hp: number | null
}

/** Vuelo tal como lo necesita la bitácora. Horas "HH:MM" tal como se reportaron, o null. */
export interface VueloDeBitacora {
  id: string
  fecha: string
  pilotoId: string
  copilotoId: string | null
  aeronave: AeronaveDeBitacora
  origen: string
  destino: string
  horaEncendido: string | null
  horaApagado: string | null
  /** En qué referencia están las horas (COL o UTC). */
  referencia: ReferenciaHoraria
  /** Tiempo total del reporte (encendido a apagado). */
  tiempoTotalMin: number
  tiempoInstrumentosMin: number | null
  /** Etiqueta del tipo de vuelo escogido al registrarlo (ej. «Ferry», «Otro: traslado»), o null. */
  tipoVueloEtiqueta: string | null
  /** Vuelo de tipo «Entrenamiento»: sus horas van en ESCUELA DE ENTRENAMIENTO, sin importar el cargo. */
  esEntrenamiento: boolean
  /**
   * Solo en los vuelos externos (ver `vueloExternoEnLaBitacora`): van en su propio renglón y sus
   * horas en las columnas de su cargo.
   */
  externo?: { cargo: CargoExterno }
}

/** Vuelo externo del tripulante (tabla vuelos_externos), con la aeronave escrita a mano. */
export interface VueloExternoDeBitacora {
  id: string
  tripulanteId: string
  fecha: string
  aeronave: Omit<AeronaveDeBitacora, 'id'>
  origen: string
  destino: string
  /** "HH:MM" tal como se reportaron (obligatorias en la base). */
  horaEncendido: string
  horaApagado: string
  referencia: ReferenciaHoraria
  /** Tiempo total del reporte (encendido a apagado). */
  tiempoTotalMin: number
  tiempoInstrumentosMin: number | null
  /** Compañía u operador del vuelo: va en OBSERVACIONES. */
  compania: string
  cargo: CargoExterno
}

/** Sesión de simulador del tripulante (tabla sesiones_simulador). */
export interface SesionDeSimulador {
  id: string
  tripulanteId: string
  fecha: string
  /**
   * Descripción opcional de la sesión («Simulador IFR estático»): va en ETAPAS si no está vacía
   * (ni es null), si no «-». OBSERVACIONES siempre dice «Simulador» (decisión de Darío,
   * 12-dic-2026).
   */
  equipo: string | null
  tiempoMin: number
}

/** Horas de la última bitácora en papel, hasta su fecha (Tripulación). */
export interface HorasPrevias {
  fechaCorte: string | null
  horas: HorasDeBitacora
}

export interface RenglonDeVuelo {
  tipo: 'vuelo'
  fecha: string
  aeronave: AeronaveDeBitacora
  etapas: string
  /** Tipos de vuelo del renglón, ya listos para OBSERVACIONES (decisión de Darío, 12-dic-2026). */
  observaciones: string
  /** Renglón de un vuelo externo (uno solo, con la aeronave escrita a mano). */
  externo: boolean
  vueloIds: string[]
  horas: HorasDeBitacora
}

export interface RenglonDeSimulador {
  tipo: 'simulador'
  fecha: string
  equipo: string | null
  sesionId: string
  horas: HorasDeBitacora
}

export type RenglonDeBitacora = RenglonDeVuelo | RenglonDeSimulador

/** Una hoja: hasta 11 renglones y sus tres filas de totales (por columna). */
export interface HojaDeBitacora {
  renglones: RenglonDeBitacora[]
  total: HorasDeBitacora
  totalAnterior: HorasDeBitacora
  granTotal: HorasDeBitacora
}

/** Vuelo que no se calcula hasta que el director lo corrija. */
export interface VueloPorVerificar {
  id: string
  fecha: string
  matricula: string
  etapa: string
  motivo: string
  /** Vuelo externo: se corrige en la página Vuelo, no en el Historial. */
  externo: boolean
}

export interface Bitacora {
  renglones: RenglonDeBitacora[]
  hojas: HojaDeBitacora[]
  /** TOTAL, TOTAL ANTERIOR y GRAN TOTAL de todo el periodo (la tabla de la pantalla). */
  total: HorasDeBitacora
  totalAnterior: HorasDeBitacora
  granTotal: HorasDeBitacora
  porVerificar: VueloPorVerificar[]
}

export function horasEnCero(): HorasDeBitacora {
  return Object.fromEntries(COLUMNAS_DE_HORAS.map((c) => [c, 0])) as HorasDeBitacora
}

export function sumarHoras(a: HorasDeBitacora, b: HorasDeBitacora): HorasDeBitacora {
  return Object.fromEntries(COLUMNAS_DE_HORAS.map((c) => [c, a[c] + b[c]])) as HorasDeBitacora
}

/** TIEMPO TOTAL de un renglón: la suma de sus casillas de vuelo (sin el simulador). */
export function tiempoTotalDeCasillas(horas: HorasDeBitacora): number {
  return COLUMNAS_DE_VUELO.reduce((s, c) => s + horas[c], 0)
}

function minutosDeHora(texto: string): number {
  return parsearHora(texto) as number
}

/**
 * Minutos entre `inicio` y `fin` ("HH:MM", hora Colombia) que caen entre INICIO_DE_LA_NOCHE y
 * FIN_DE_LA_NOCHE; si `fin` es más temprano que `inicio`, cruzó la medianoche. null si falta una
 * de las dos horas o no es "HH:MM".
 */
export function minutosNocturnos(inicio: string | null, fin: string | null): number | null {
  const desdeMin = parsearHora(inicio)
  const finDelDia = parsearHora(fin)
  if (desdeMin === null || finDelDia === null) return null
  const hastaMin = finDelDia < desdeMin ? finDelDia + MINUTOS_POR_DIA : finDelDia
  const desde = minutosDeHora(INICIO_DE_LA_NOCHE)
  const hasta = minutosDeHora(FIN_DE_LA_NOCHE)
  let noche = 0
  // Ventanas de noche del día anterior, del mismo día y del siguiente (dura menos de 24 h).
  for (let dia = -1; dia <= 1; dia++) {
    const a = dia * MINUTOS_POR_DIA + desde
    const b = (dia + 1) * MINUTOS_POR_DIA + hasta
    noche += Math.max(0, Math.min(hastaMin, b) - Math.max(desdeMin, a))
  }
  return noche
}

/**
 * Día, noche e instrumentos de un vuelo (regla de Darío): Día = total − instrumentos; la noche se
 * descuenta primero de Día y, si no alcanza, de instrumentos. Día + Noche + Instrum = total.
 * La noche no puede pasar del tiempo total.
 */
export function repartirTiempos(
  total: number,
  instrumentos: number,
  nocturnos: number,
): { dia: number; noche: number; instrumentos: number } {
  const noche = Math.min(nocturnos, total)
  const diaReportado = total - instrumentos
  return {
    dia: Math.max(0, diaReportado - noche),
    noche,
    instrumentos: instrumentos - Math.max(0, noche - diaReportado),
  }
}

/** Minutos nocturnos entre encendido y apagado, pasados a hora Colombia (null si falta uno). */
function nocheDelVuelo(v: VueloDeBitacora): number | null {
  return minutosNocturnos(
    horaEnColombia(v.horaEncendido, v.referencia),
    horaEnColombia(v.horaApagado, v.referencia),
  )
}

/** Por qué un vuelo no se puede calcular, o null si se puede. */
export function motivoPorVerificar(v: VueloDeBitacora): string | null {
  if (nocheDelVuelo(v) === null) return 'Falta la hora de encendido o de apagado.'
  const instrumentos = v.tiempoInstrumentosMin ?? 0
  if (instrumentos > v.tiempoTotalMin) {
    return `Instrumentos (${formatearDuracion(instrumentos)}) mayor que el tiempo total (${formatearDuracion(v.tiempoTotalMin)}).`
  }
  return null
}

/** Grupo de columnas donde van las horas de un vuelo. */
export type GrupoDeColumnas = 'escuela' | 'copiloto' | 'autonomo'

/**
 * Dónde van las horas del vuelo para el tripulante: entrenamiento → ESCUELA sin importar el cargo
 * (decisión de Darío, 12-dic-2026); un vuelo externo, según el cargo escogido al registrarlo
 * (Copiloto → COPILOTO, Autónomo → AUTÓNOMO; 14-dic-2026); uno de la compañía, según si fue el
 * piloto (AUTÓNOMO) o el copiloto (COPILOTO).
 */
export function grupoDelVuelo(vuelo: VueloDeBitacora, tripulanteId: string): GrupoDeColumnas {
  if (vuelo.esEntrenamiento) return 'escuela'
  if (vuelo.externo) return vuelo.externo.cargo === 'autonomo' ? 'autonomo' : 'copiloto'
  return vuelo.pilotoId === tripulanteId ? 'autonomo' : 'copiloto'
}

/**
 * Horas de un vuelo (que se puede calcular) en las columnas de `grupoDelVuelo`; ESCUELA: Día →
 * DOBLE COM, Noche → NOCHE, Instrum → INSTRUM. SIM (SOLO no se usa). TIEMPO TOTAL = suma de esas
 * casillas.
 */
export function horasDelVuelo(vuelo: VueloDeBitacora, tripulanteId: string): HorasDeBitacora {
  const horas = horasEnCero()
  const r = repartirTiempos(
    vuelo.tiempoTotalMin,
    vuelo.tiempoInstrumentosMin ?? 0,
    nocheDelVuelo(vuelo) ?? 0,
  )
  const grupo = grupoDelVuelo(vuelo, tripulanteId)
  if (grupo === 'escuela') {
    horas.escuelaDobleComando = r.dia
    horas.escuelaNoche = r.noche
    horas.escuelaInstrumentosSim = r.instrumentos
  } else if (grupo === 'autonomo') {
    horas.autonomoDia = r.dia
    horas.autonomoNoche = r.noche
    horas.autonomoInstrumentos = r.instrumentos
  } else {
    horas.copilotoDia = r.dia
    horas.copilotoNoche = r.noche
    horas.copilotoInstrumentos = r.instrumentos
  }
  horas.tiempoTotal = tiempoTotalDeCasillas(horas)
  return horas
}

/**
 * Un vuelo externo como vuelo de la bitácora, para calcularlo con las mismas reglas que los de la
 * compañía: la aeronave escrita a mano (con un id propio, para que nunca se una con otra), las
 * etapas, «Vuelo externo – <compañía>» como tipo de vuelo (va en OBSERVACIONES) y su cargo. El
 * tripulante de la bitácora queda como `pilotoId`; el cargo lo decide `externo.cargo`.
 */
export function vueloExternoEnLaBitacora(e: VueloExternoDeBitacora): VueloDeBitacora {
  return {
    id: e.id,
    fecha: e.fecha,
    pilotoId: e.tripulanteId,
    copilotoId: null,
    aeronave: { ...e.aeronave, id: `externo:${e.id}` },
    origen: e.origen,
    destino: e.destino,
    horaEncendido: e.horaEncendido,
    horaApagado: e.horaApagado,
    referencia: e.referencia,
    tiempoTotalMin: e.tiempoTotalMin,
    tiempoInstrumentosMin: e.tiempoInstrumentosMin,
    tipoVueloEtiqueta: observacionesDeVueloExterno(e.compania),
    esEntrenamiento: e.cargo === 'entrenamiento',
    externo: { cargo: e.cargo },
  }
}

/** Horas de una sesión de simulador: solo ENTRENADOR (no suma en el tiempo total). */
export function horasDeLaSesion(sesion: SesionDeSimulador): HorasDeBitacora {
  return { ...horasEnCero(), simulador: sesion.tiempoMin }
}

/** Orden por fecha reportada y, dentro de ella, por hora Colombia; sin hora, al final. */
function compararPorFechaYHora(a: VueloDeBitacora, b: VueloDeBitacora): number {
  const porFecha = a.fecha.localeCompare(b.fecha)
  if (porFecha !== 0) return porFecha
  const ma = minutoDeOrdenEnColombia(a.horaEncendido, a.referencia)
  const mb = minutoDeOrdenEnColombia(b.horaEncendido, b.referencia)
  return ma === mb ? a.id.localeCompare(b.id) : ma < mb ? -1 : 1
}

/** Etapas encadenadas de vuelos ya ordenados por hora. */
export function textoDeEtapas(vuelos: readonly Pick<VueloDeBitacora, 'origen' | 'destino'>[]) {
  let texto = ''
  let ultimoDestino: string | null = null
  for (const v of vuelos) {
    if (ultimoDestino === null) texto = `${v.origen} - ${v.destino}`
    else if (v.origen === ultimoDestino) texto += ` - ${v.destino}`
    else texto += ` / ${v.origen} - ${v.destino}`
    ultimoDestino = v.destino
  }
  return texto
}

/**
 * OBSERVACIONES de un renglón de vuelo: los tipos de vuelo escogidos al registrar cada vuelo del
 * renglón, sin repetir, en el orden en que se volaron, separados por « / ». Un vuelo sin tipo no
 * agrega nada; si ninguno tiene tipo, «-» (decisión de Darío, 12-dic-2026).
 */
export function textoDeObservaciones(
  vuelos: readonly Pick<VueloDeBitacora, 'tipoVueloEtiqueta'>[],
): string {
  const tipos: string[] = []
  for (const v of vuelos) {
    const t = v.tipoVueloEtiqueta?.trim()
    if (t && !tipos.includes(t)) tipos.push(t)
  }
  return tipos.length === 0 ? '-' : tipos.join(' / ')
}

/**
 * Renglones de la bitácora: uno por fecha y aeronave (vuelos que se pueden calcular, por hora
 * Colombia), uno por vuelo externo y uno por sesión de simulador, todos por fecha. En la misma
 * fecha, los renglones de vuelo (de la compañía y externos) van por la hora Colombia de su primer
 * encendido (cada grupo entra al mapa con su primer vuelo, y los vuelos ya van ordenados) y el
 * simulador va después de los vuelos.
 */
export function renglonesDeBitacora(
  vuelos: readonly VueloDeBitacora[],
  tripulanteId: string,
  sesiones: readonly SesionDeSimulador[] = [],
): RenglonDeBitacora[] {
  const ordenados = vuelos.filter((v) => motivoPorVerificar(v) === null).sort(compararPorFechaYHora)
  const grupos = new Map<string, VueloDeBitacora[]>()
  for (const v of ordenados) {
    // Un vuelo externo nunca se une con otro: su clave es su id.
    const clave = v.externo ? `externo|${v.id}` : `${v.fecha}|${v.aeronave.id}`
    grupos.set(clave, [...(grupos.get(clave) ?? []), v])
  }
  const deVuelo: RenglonDeBitacora[] = [...grupos.values()].map((grupo) => ({
    tipo: 'vuelo',
    fecha: grupo[0].fecha,
    aeronave: grupo[0].aeronave,
    etapas: textoDeEtapas(grupo),
    observaciones: textoDeObservaciones(grupo),
    externo: grupo[0].externo !== undefined,
    vueloIds: grupo.map((v) => v.id),
    horas: grupo.reduce((s, v) => sumarHoras(s, horasDelVuelo(v, tripulanteId)), horasEnCero()),
  }))
  const deSimulador: RenglonDeBitacora[] = [...sesiones]
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id))
    .map((s) => ({
      tipo: 'simulador',
      fecha: s.fecha,
      equipo: s.equipo,
      sesionId: s.id,
      horas: horasDeLaSesion(s),
    }))
  // sort es estable: dentro de la misma fecha conserva el orden de los vuelos y deja el simulador después.
  return [...deVuelo, ...deSimulador].sort((a, b) => a.fecha.localeCompare(b.fecha))
}

/**
 * Hojas de 11 renglones (siempre al menos una). En cada hoja: TOTAL = esa hoja; TOTAL ANTERIOR =
 * todo lo anterior (hojas previas y `anteriorInicial`); GRAN TOTAL = TOTAL + TOTAL ANTERIOR.
 */
export function hojasDeBitacora(
  renglones: readonly RenglonDeBitacora[],
  anteriorInicial: HorasDeBitacora,
  porHoja = RENGLONES_POR_HOJA,
): HojaDeBitacora[] {
  const hojas: HojaDeBitacora[] = []
  let anterior = anteriorInicial
  for (let i = 0; i === 0 || i < renglones.length; i += porHoja) {
    const deLaHoja = renglones.slice(i, i + porHoja)
    const total = deLaHoja.reduce((s, r) => sumarHoras(s, r.horas), horasEnCero())
    const granTotal = sumarHoras(total, anterior)
    hojas.push({ renglones: deLaHoja, total, totalAnterior: anterior, granTotal })
    anterior = granTotal
  }
  return hojas
}

export interface EntradaDeBitacora {
  tripulanteId: string
  /** Vuelos del tripulante (como piloto o copiloto); los de otros se ignoran. */
  vuelos: readonly VueloDeBitacora[]
  /** Sesiones de simulador; las de otros tripulantes se ignoran. */
  sesiones?: readonly SesionDeSimulador[]
  /** Vuelos externos (Fase 9.3b); los de otros tripulantes se ignoran. */
  externos?: readonly VueloExternoDeBitacora[]
  previas: HorasPrevias | null
  desde: string
  hasta: string
}

/** Bitácora de un piloto para un periodo [desde, hasta] (fechas incluidas). */
export function bitacoraDelPiloto(e: EntradaDeBitacora): Bitacora {
  const corte = e.previas?.fechaCorte ?? null
  const despuesDelCorte = (fecha: string) => corte === null || fecha > corte
  const externos = (e.externos ?? [])
    .filter((x) => x.tripulanteId === e.tripulanteId)
    .map(vueloExternoEnLaBitacora)
  const propios = [...e.vuelos, ...externos].filter(
    (v) =>
      (v.pilotoId === e.tripulanteId || v.copilotoId === e.tripulanteId) &&
      despuesDelCorte(v.fecha),
  )
  const sesiones = (e.sesiones ?? []).filter(
    (s) => s.tripulanteId === e.tripulanteId && despuesDelCorte(s.fecha),
  )
  const enElPeriodo = (fecha: string) => fecha >= e.desde && fecha <= e.hasta
  const anteriores = renglonesDeBitacora(
    propios.filter((v) => v.fecha < e.desde),
    e.tripulanteId,
    sesiones.filter((s) => s.fecha < e.desde),
  )
  const totalAnterior = anteriores.reduce(
    (s, r) => sumarHoras(s, r.horas),
    e.previas?.horas ?? horasEnCero(),
  )
  const renglones = renglonesDeBitacora(
    propios.filter((v) => enElPeriodo(v.fecha)),
    e.tripulanteId,
    sesiones.filter((s) => enElPeriodo(s.fecha)),
  )
  const hojas = hojasDeBitacora(renglones, totalAnterior)
  const total = renglones.reduce((s, r) => sumarHoras(s, r.horas), horasEnCero())

  const porVerificar = propios
    .filter((v) => v.fecha <= e.hasta)
    .map((v) => ({ v, motivo: motivoPorVerificar(v) }))
    .filter((x): x is { v: VueloDeBitacora; motivo: string } => x.motivo !== null)
    .sort((a, b) => compararPorFechaYHora(a.v, b.v))
    .map(({ v, motivo }) => ({
      id: v.id,
      fecha: v.fecha,
      matricula: v.aeronave.matricula,
      etapa: `${v.origen} - ${v.destino}`,
      motivo,
      externo: v.externo !== undefined,
    }))

  return {
    renglones,
    hojas,
    total,
    totalAnterior,
    granTotal: sumarHoras(total, totalAnterior),
    porVerificar,
  }
}

// --- Periodo, nombres y encabezado ------------------------------------------------------------

export type PeriodoDeBitacora =
  { tipo: 'mes'; anioMes: string } | { tipo: 'rango'; desde: string; hasta: string }

const PATRON_MES = /^\d{4}-(0[1-9]|1[0-2])$/

/** Qué está mal en el periodo elegido, o null si está bien. */
export function errorDelPeriodo(p: PeriodoDeBitacora): string | null {
  if (p.tipo === 'mes') return PATRON_MES.test(p.anioMes) ? null : 'Elige un mes.'
  if (!esFechaValida(p.desde) || !esFechaValida(p.hasta)) return 'Escribe las dos fechas.'
  if (p.desde > p.hasta) return 'La fecha «Desde» no puede ser posterior a «Hasta».'
  return null
}

/** Primer y último día del periodo (válido). */
export function limitesDelPeriodo(p: PeriodoDeBitacora): { desde: string; hasta: string } {
  if (p.tipo === 'mes') return { desde: `${p.anioMes}-01`, hasta: finDelMes(p.anioMes) }
  return { desde: p.desde, hasta: p.hasta }
}

const ddmmaaaa = (fecha: string) => {
  const { anio, mes, dia } = partesDeFecha(fecha)
  return `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${anio}`
}

/** "diciembre de 2026" o "01/12/2026 a 15/12/2026". */
export function textoDelPeriodo(p: PeriodoDeBitacora): string {
  if (p.tipo === 'mes') {
    const [anio, mes] = p.anioMes.split('-').map(Number)
    return `${NOMBRES_DE_MES[mes - 1].toLowerCase()} de ${anio}`
  }
  return `${ddmmaaaa(p.desde)} a ${ddmmaaaa(p.hasta)}`
}

/** Clave corta del periodo para nombres: "2026-12" o "01-12 a 15-12-26". */
function claveCortaDelPeriodo(p: PeriodoDeBitacora): string {
  if (p.tipo === 'mes') return p.anioMes
  const d = partesDeFecha(p.desde)
  const h = partesDeFecha(p.hasta)
  const dos = (n: number) => String(n).padStart(2, '0')
  return `${dos(d.dia)}-${dos(d.mes)} a ${dos(h.dia)}-${dos(h.mes)}-${dos(h.anio % 100)}`
}

/** Máximo de caracteres del nombre de una hoja de Excel. */
const LARGO_MAXIMO_DE_HOJA = 31

/**
 * Nombre de cada hoja: "<piloto> <periodo>", y " (2)", " (3)"… en las hojas adicionales. Sin los
 * caracteres que Excel no acepta y recortando el nombre del piloto para no pasar de 31.
 */
export function nombreDeHojaDeBitacora(
  piloto: string,
  periodo: PeriodoDeBitacora,
  indice: number,
): string {
  const sufijo = indice === 0 ? '' : ` (${indice + 1})`
  const clave = claveCortaDelPeriodo(periodo)
  const limpio = piloto
    .replace(/[[\]:*?/\\']/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const espacio = LARGO_MAXIMO_DE_HOJA - sufijo.length - clave.length - 1
  return `${limpio.slice(0, espacio).trim()} ${clave}${sufijo}`
}

/** "BITACORA_HORAS_PRUEBA_Piloto_2026-12.xlsx" o "…_2026-12-01_a_2026-12-15.xlsx". */
export function nombreDeArchivoDeBitacora(piloto: string, periodo: PeriodoDeBitacora): string {
  const nombre = piloto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  const clave = periodo.tipo === 'mes' ? periodo.anioMes : `${periodo.desde}_a_${periodo.hasta}`
  return `BITACORA_HORAS_${nombre}_${clave}.xlsx`
}

/** Encabezado de impresión: «Bitácora de horas — <piloto> — <periodo>». */
export function encabezadoDeBitacora(piloto: string, periodo: PeriodoDeBitacora): string {
  return `Bitácora de horas — ${piloto} — ${textoDelPeriodo(periodo)}`
}

/** Lo que lleva un renglón de simulador en las columnas del avión, y en ETAPAS sin descripción. */
export const SIN_DATO_DE_SIMULADOR = '-'

/** Columnas de texto de un renglón (B a H y OBSERVACIONES), tal como van en el Excel y en pantalla. */
export interface TextosDelRenglon {
  marca: string
  clase: string
  tipo: string
  matricula: string
  marcaMotor: string
  hp: string
  etapas: string
  observaciones: string
}

/** Lo que escribe siempre OBSERVACIONES en un renglón de simulador. */
export const OBSERVACIONES_DE_SIMULADOR = 'Simulador'

/**
 * Textos de un renglón (vacío = celda en blanco). Vuelo: las características de su aeronave, las
 * etapas y en OBSERVACIONES los tipos de vuelo del renglón (ver `textoDeObservaciones`). Simulador:
 * «-» en las columnas del avión; ETAPAS lleva la descripción que escribió quien la reportó, o «-»
 * si no escribió nada; OBSERVACIONES siempre dice «Simulador» (decisión de Darío, 12-dic-2026).
 */
export function textosDelRenglon(r: RenglonDeBitacora): TextosDelRenglon {
  if (r.tipo === 'simulador') {
    const s = SIN_DATO_DE_SIMULADOR
    return {
      marca: s,
      clase: s,
      tipo: s,
      matricula: s,
      marcaMotor: s,
      hp: s,
      etapas: r.equipo === null || r.equipo.trim() === '' ? s : r.equipo,
      observaciones: OBSERVACIONES_DE_SIMULADOR,
    }
  }
  const a = r.aeronave
  return {
    marca: a.marca ?? '',
    clase: a.clase ?? '',
    tipo: a.tipo ?? '',
    matricula: a.matricula,
    marcaMotor: a.marcaMotor ?? '',
    hp: a.hp ? String(a.hp) : '',
    etapas: r.etapas,
    observaciones: r.observaciones,
  }
}

/**
 * Matrículas (sin repetir, en orden) de las aeronaves de la flota de los renglones a las que les
 * falta marca, clase o tipo: la bitácora las muestra vacías hasta que se completen en
 * Mantenimiento. Los vuelos externos no cuentan: su aeronave se escribe completa al registrarlos.
 */
export function aeronavesIncompletas(renglones: readonly RenglonDeBitacora[]): string[] {
  const faltan = new Set<string>()
  for (const r of renglones) {
    if (r.tipo !== 'vuelo' || r.externo) continue
    const a = r.aeronave
    if (!a.marca || !a.clase || !a.tipo) faltan.add(a.matricula)
  }
  return [...faltan]
}
